import type { Context, Hono, MiddlewareHandler } from "hono";
import { z } from "zod";
import type { AuthConfig, SignInResult, SignUpResult } from "../../../shared/types";
import type { AppDeps, Env } from "../app";
import { randomToken } from "../lib/crypto";
import type { TokenSet } from "./cognito";
import { AuthFlowError } from "./errors";

/**
 * Email and password sign-in, sign-up and password reset, for the app's own pages.
 *
 * The browser talks only to these routes. They call Cognito from the server, signed with the app
 * client's secret, and on success create the same server-side session the Google flow creates, so
 * everything after sign-in is unchanged.
 *
 * Turnstile is NOT verified here. A token can be checked only once, and the one place every email
 * sign-up passes through (even one sent straight to Cognito) is the pre sign-up trigger, so that is
 * where it is checked. This route only refuses to start a sign-up when Turnstile is not set up.
 */

const MFA_TTL_SECONDS = 180; // Cognito's own session for the challenge lasts 3 minutes

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.").max(254));
// Cognito enforces the password policy; here the size is only bounded.
const password = z.string().min(1, "Enter your password.").max(256);
const code = z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code.");

const signUpBody = z.object({
  email,
  password,
  name: z.string().trim().max(100).optional(),
  // Required for browsers (checked below); the Android app is exempt and sends none.
  turnstileToken: z.string().max(2048).optional(),
});
const signInBody = z.object({ email, password });
const mfaBody = z.object({ challengeId: z.string().min(1).max(200), code });
const confirmBody = z.object({ email, code });
const emailBody = z.object({ email });
const resetBody = z.object({ email, code, password });

export interface PasswordRouteContext {
  app: Hono<Env>;
  deps: AppDeps;
  csrf: MiddlewareHandler<Env>;
  /**
   * Verifies the tokens, creates the user and the session, and sets the cookie. For the Android app
   * (no cookie) it returns the session token instead; for browsers it returns null.
   */
  finishSignIn: (c: Context<Env>, tokens: TokenSet) => Promise<string | null>;
  log: (msg: string, data?: Record<string, unknown>) => void;
}

export function registerPasswordRoutes({ app, deps, csrf, finishSignIn, log }: PasswordRouteContext) {
  /** Parse the body, run the handler, and turn AuthFlowError into a JSON error the page can show. */
  const route =
    <S extends z.ZodType>(schema: S, handler: (c: Context<Env>, body: z.infer<S>) => Promise<Response>) =>
    async (c: Context<Env>) => {
      const body = schema.parse(await c.req.json().catch(() => ({})));
      try {
        return await handler(c, body);
      } catch (err) {
        if (err instanceof AuthFlowError) {
          // The detail is for the logs only (no email, password or code is ever included).
          log("Auth flow error", { path: c.req.path, code: err.code, detail: err.detail });
          return c.json({ error: err.code, message: err.message }, err.status);
        }
        throw err;
      }
    };

  /** What the sign-in and sign-up pages need to adapt to this deployment. */
  app.get("/auth/config", async (c) => {
    const cfg = await deps.config();
    return c.json<AuthConfig>({ providers: cfg.providers, turnstileSiteKey: cfg.turnstileSiteKey ?? null });
  });

  app.post(
    "/auth/signup",
    csrf,
    route(signUpBody, async (c, body) => {
      const fromApp = c.req.header("x-client") === "app";
      const common = { email: body.email, password: body.password, name: body.name || undefined };
      let res;
      if (fromApp) {
        // The app has no Turnstile widget; the pre sign-up trigger lets this marker through.
        res = await deps.auth.signUp({ ...common, app: true });
      } else {
        const cfg = await deps.config();
        // Fail closed: without Turnstile there is no bot protection, so email sign-up is off.
        if (!cfg.turnstileSiteKey) throw new AuthFlowError("signup_unavailable", "Turnstile is not configured");
        if (!body.turnstileToken) {
          return c.json({ error: "invalid_request", message: "Complete the check to continue." }, 400);
        }
        res = await deps.auth.signUp({ ...common, turnstileToken: body.turnstileToken });
      }
      return c.json<SignUpResult>({ email: body.email, destination: res.destination });
    }),
  );

  app.post(
    "/auth/signup/confirm",
    csrf,
    route(confirmBody, async (c, body) => {
      await deps.auth.confirmSignUp(body);
      return c.json({ ok: true });
    }),
  );

  app.post(
    "/auth/signup/resend",
    csrf,
    route(emailBody, async (c, body) => {
      const res = await deps.auth.resendConfirmation(body.email);
      return c.json({ destination: res.destination });
    }),
  );

  app.post(
    "/auth/signin",
    csrf,
    route(signInBody, async (c, body) => {
      try {
        const result = await deps.auth.passwordSignIn(body);
        if (result.kind === "mfa") {
          const challengeId = randomToken();
          await deps.kv.putMfaChallenge(challengeId, {
            username: result.username,
            session: result.session,
            expiresAt: Math.floor(Date.now() / 1000) + MFA_TTL_SECONDS,
          });
          return c.json<SignInResult>({ status: "mfa", challengeId });
        }
        const token = await finishSignIn(c, result);
        return c.json<SignInResult>({ status: "signed_in", ...(token ? { token } : {}) });
      } catch (err) {
        // The password was right but the email was never verified: send a fresh code and say so.
        if (err instanceof AuthFlowError && err.code === "unconfirmed") {
          const sent = await deps.auth.resendConfirmation(body.email);
          return c.json<SignInResult>({ status: "verify", email: body.email, destination: sent.destination });
        }
        throw err;
      }
    }),
  );

  app.post(
    "/auth/signin/mfa",
    csrf,
    route(mfaBody, async (c, body) => {
      const challenge = await deps.kv.getMfaChallenge(body.challengeId);
      if (!challenge) throw new AuthFlowError("challenge_expired");
      // A wrong code throws before the challenge is deleted, so the person can retry.
      const tokens = await deps.auth.completeMfa({ username: challenge.username, session: challenge.session, code: body.code });
      await deps.kv.deleteMfaChallenge(body.challengeId);
      const token = await finishSignIn(c, tokens);
      return c.json<SignInResult>({ status: "signed_in", ...(token ? { token } : {}) });
    }),
  );

  app.post(
    "/auth/password/forgot",
    csrf,
    route(emailBody, async (c, body) => {
      try {
        await deps.auth.forgotPassword(body.email);
      } catch (err) {
        // Same answer whether or not the address has an account, so this cannot be used to find out.
        if (err instanceof AuthFlowError && (err.code === "too_many_requests" || err.code === "unavailable")) throw err;
        log("Password reset not sent", { code: err instanceof AuthFlowError ? err.code : "unknown" });
      }
      return c.json({ ok: true });
    }),
  );

  app.post(
    "/auth/password/reset",
    csrf,
    route(resetBody, async (c, body) => {
      await deps.auth.confirmForgotPassword(body);
      return c.json({ ok: true });
    }),
  );
}
