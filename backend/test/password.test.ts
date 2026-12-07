import { beforeEach, describe, expect, it } from "vitest";
import { createApp, CSRF_HEADER, ORIGIN_VERIFY_HEADER, SESSION_TTL_SECONDS } from "../src/app";
import { AuthFlowError } from "../src/auth/errors";
import { SESSION_COOKIE } from "../src/lib/cookies";
import { sha256Base64Url } from "../src/lib/crypto";
import { CONFIG, makeDeps, ORIGIN_VERIFY, USER_ID } from "./fakes";

function setup(config = CONFIG) {
  const ctx = makeDeps({ config: async () => config });
  const app = createApp(ctx.deps);
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    app.request(path, {
      method: "POST",
      headers: {
        [ORIGIN_VERIFY_HEADER]: ORIGIN_VERIFY,
        [CSRF_HEADER]: "1",
        "content-type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
    });
  const get = (path: string) => app.request(path, { headers: { [ORIGIN_VERIFY_HEADER]: ORIGIN_VERIFY } });
  return { ...ctx, app, post, get };
}

const GOOD_SIGN_UP = { email: "Ada@Example.com ", password: "Correct-horse-9", name: "Ada", turnstileToken: "token-1" };

describe("GET /auth/config", () => {
  it("tells the pages which providers exist and the public Turnstile site key", async () => {
    const res = await setup().get("/auth/config");
    expect(await res.json()).toEqual({ providers: ["Google"], turnstileSiteKey: "site-key" });
  });

  it("reports a null site key when Turnstile is not set up", async () => {
    const res = await setup({ ...CONFIG, turnstileSiteKey: undefined }).get("/auth/config");
    expect(await res.json()).toEqual({ providers: ["Google"], turnstileSiteKey: null });
  });
});

describe("POST /auth/signup", () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup();
  });

  it("signs up with a normalized email and forwards the Turnstile token to Cognito", async () => {
    const res = await ctx.post("/auth/signup", GOOD_SIGN_UP);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ email: "ada@example.com", destination: "a***@e***.com" });
    expect(ctx.auth.signUp).toHaveBeenCalledWith({
      email: "ada@example.com",
      password: "Correct-horse-9",
      name: "Ada",
      turnstileToken: "token-1",
    });
  });

  it("refuses to start when Turnstile is not set up (fails closed)", async () => {
    const closed = setup({ ...CONFIG, turnstileSiteKey: undefined });
    const res = await closed.post("/auth/signup", GOOD_SIGN_UP);
    expect(res.status).toBe(400);
    expect((await res.json()) as { error: string }).toMatchObject({ error: "signup_unavailable" });
    expect(closed.auth.signUp).not.toHaveBeenCalled();
  });

  it("requires a Turnstile token and a valid email", async () => {
    const noToken = await ctx.post("/auth/signup", { ...GOOD_SIGN_UP, turnstileToken: "" });
    expect(noToken.status).toBe(400);
    const badEmail = await ctx.post("/auth/signup", { ...GOOD_SIGN_UP, email: "not-an-email" });
    expect(badEmail.status).toBe(400);
    expect(((await badEmail.json()) as { message: string }).message).toBe("Enter a valid email address.");
    expect(ctx.auth.signUp).not.toHaveBeenCalled();
  });

  it("requires the CSRF header", async () => {
    const res = await ctx.app.request("/auth/signup", {
      method: "POST",
      headers: { [ORIGIN_VERIFY_HEADER]: ORIGIN_VERIFY, "content-type": "application/json" },
      body: JSON.stringify(GOOD_SIGN_UP),
    });
    expect(res.status).toBe(403);
  });

  it.each([
    ["user_exists", 400],
    ["invalid_password", 400],
    ["turnstile_failed", 400],
    ["too_many_requests", 429],
  ] as const)("returns Cognito's %s as a readable error", async (code, status) => {
    ctx.auth.signUp.mockRejectedValueOnce(new AuthFlowError(code));
    const res = await ctx.post("/auth/signup", GOOD_SIGN_UP);
    expect(res.status).toBe(status);
    const body = (await res.json()) as { error: string; message: string };
    expect(body.error).toBe(code);
    expect(body.message.length).toBeGreaterThan(10);
  });
});

describe("email verification", () => {
  it("confirms a code and can send a new one", async () => {
    const ctx = setup();
    expect((await ctx.post("/auth/signup/confirm", { email: "a@example.com", code: " 123456 " })).status).toBe(200);
    expect(ctx.auth.confirmSignUp).toHaveBeenCalledWith({ email: "a@example.com", code: "123456" });
    const resend = await ctx.post("/auth/signup/resend", { email: "a@example.com" });
    expect(await resend.json()).toEqual({ destination: "a***@e***.com" });
  });

  it("rejects a code that is not six digits without calling Cognito", async () => {
    const ctx = setup();
    const res = await ctx.post("/auth/signup/confirm", { email: "a@example.com", code: "12ab" });
    expect(res.status).toBe(400);
    expect(ctx.auth.confirmSignUp).not.toHaveBeenCalled();
  });

  it("explains an expired or wrong code", async () => {
    const ctx = setup();
    ctx.auth.confirmSignUp.mockRejectedValueOnce(new AuthFlowError("expired_code"));
    const res = await ctx.post("/auth/signup/confirm", { email: "a@example.com", code: "123456" });
    expect(((await res.json()) as { error: string }).error).toBe("expired_code");
  });
});

describe("POST /auth/signin", () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup();
  });

  it("starts a session, records the user and revokes Cognito's refresh token", async () => {
    const res = await ctx.post("/auth/signin", { email: "A@example.com", password: "pw" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "signed_in" });
    expect(ctx.auth.passwordSignIn).toHaveBeenCalledWith({ email: "a@example.com", password: "pw" });
    // Password sign-in has no nonce to check.
    expect(ctx.auth.verifyIdToken).toHaveBeenCalledWith("id-token");
    expect(ctx.auth.revokeRefreshToken).toHaveBeenCalledWith("refresh-token");
    expect(ctx.repo.upsertUser).toHaveBeenCalledWith({ id: USER_ID, email: "a@example.com", name: "Ada" });

    const cookie = res.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`)) ?? "";
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain(`Max-Age=${SESSION_TTL_SECONDS}`);
    const token = decodeURIComponent(cookie.split(";")[0]?.split("=")[1] ?? "");
    expect((await ctx.kv.getSession(sha256Base64Url(token)))?.userId).toBe(USER_ID);
  });

  it("does not start a session on a wrong password", async () => {
    ctx.auth.passwordSignIn.mockRejectedValueOnce(new AuthFlowError("invalid_credentials"));
    const res = await ctx.post("/auth/signin", { email: "a@example.com", password: "nope" });
    expect(res.status).toBe(401);
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(ctx.kv.sessions.size).toBe(0);
    expect(ctx.repo.upsertUser).not.toHaveBeenCalled();
  });

  it("sends an unverified account to the verification step with a fresh code", async () => {
    ctx.auth.passwordSignIn.mockRejectedValueOnce(new AuthFlowError("unconfirmed"));
    const res = await ctx.post("/auth/signin", { email: "a@example.com", password: "pw" });
    expect(await res.json()).toEqual({ status: "verify", email: "a@example.com", destination: "a***@e***.com" });
    expect(ctx.auth.resendConfirmation).toHaveBeenCalledWith("a@example.com");
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it("does not sign in if the ID token cannot be verified", async () => {
    ctx.auth.verifyIdToken.mockRejectedValueOnce(new Error("bad signature"));
    const res = await ctx.post("/auth/signin", { email: "a@example.com", password: "pw" });
    expect(res.status).toBe(500);
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(ctx.kv.sessions.size).toBe(0);
  });

  it("pauses for an authenticator code, keeps Cognito's session server-side, and signs in after it", async () => {
    ctx.auth.passwordSignIn.mockResolvedValueOnce({ kind: "mfa", session: "cognito-session", username: "internal-user" });
    const first = await ctx.post("/auth/signin", { email: "a@example.com", password: "pw" });
    const { status, challengeId } = (await first.json()) as { status: string; challengeId: string };
    expect(status).toBe("mfa");
    expect(JSON.stringify(await ctx.kv.getMfaChallenge(challengeId))).toContain("cognito-session");
    expect(first.headers.getSetCookie()).toEqual([]);

    const second = await ctx.post("/auth/signin/mfa", { challengeId, code: "654321" });
    expect(await second.json()).toEqual({ status: "signed_in" });
    expect(ctx.auth.completeMfa).toHaveBeenCalledWith({ username: "internal-user", session: "cognito-session", code: "654321" });
    expect(second.headers.getSetCookie().some((c) => c.startsWith(`${SESSION_COOKIE}=`))).toBe(true);
    // Used once.
    expect(await ctx.kv.getMfaChallenge(challengeId)).toBeNull();
  });

  it("lets a mistyped authenticator code be retried", async () => {
    ctx.auth.passwordSignIn.mockResolvedValueOnce({ kind: "mfa", session: "s", username: "u" });
    const { challengeId } = (await (await ctx.post("/auth/signin", { email: "a@example.com", password: "pw" })).json()) as {
      challengeId: string;
    };
    ctx.auth.completeMfa.mockRejectedValueOnce(new AuthFlowError("invalid_code"));
    const bad = await ctx.post("/auth/signin/mfa", { challengeId, code: "000000" });
    expect(bad.status).toBe(400);
    expect(await ctx.kv.getMfaChallenge(challengeId)).not.toBeNull();
  });

  it("rejects an unknown or expired MFA challenge", async () => {
    const res = await ctx.post("/auth/signin/mfa", { challengeId: "nope", code: "123456" });
    expect(((await res.json()) as { error: string }).error).toBe("challenge_expired");
    expect(ctx.auth.completeMfa).not.toHaveBeenCalled();
  });
});

describe("password reset", () => {
  it("answers the same whether or not the account exists", async () => {
    const ctx = setup();
    ctx.auth.forgotPassword.mockRejectedValueOnce(new AuthFlowError("invalid_code"));
    const res = await ctx.post("/auth/password/forgot", { email: "nobody@example.com" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("still reports throttling", async () => {
    const ctx = setup();
    ctx.auth.forgotPassword.mockRejectedValueOnce(new AuthFlowError("too_many_requests"));
    const res = await ctx.post("/auth/password/forgot", { email: "a@example.com" });
    expect(res.status).toBe(429);
  });

  it("sets the new password with the emailed code", async () => {
    const ctx = setup();
    const res = await ctx.post("/auth/password/reset", { email: "a@example.com", code: "123456", password: "New-password-1" });
    expect(res.status).toBe(200);
    expect(ctx.auth.confirmForgotPassword).toHaveBeenCalledWith({ email: "a@example.com", code: "123456", password: "New-password-1" });
  });

  it("explains a weak new password", async () => {
    const ctx = setup();
    ctx.auth.confirmForgotPassword.mockRejectedValueOnce(new AuthFlowError("invalid_password"));
    const res = await ctx.post("/auth/password/reset", { email: "a@example.com", code: "123456", password: "short" });
    expect(((await res.json()) as { error: string }).error).toBe("invalid_password");
  });
});
