import { randomBytes } from "node:crypto";
import type { PreSignUpTriggerEvent } from "aws-lambda";

/**
 * Cognito pre sign-up trigger: links social sign-ins (Google, Apple, Microsoft) to one
 * canonical email user per address, so a person gets the same account (same `sub`, same data)
 * however they sign in.
 *
 *  - Links only when the identity provider vouches for the email (email_verified = true, or a
 *    provider configured as trusted, such as Microsoft personal accounts).
 *  - Links only into a confirmed user with a verified email. An unconfirmed user with the
 *    same email (someone signed up but never proved they own the address) is deleted rather
 *    than linked, which blocks "pre-hijacking" an account by registering a victim's email first.
 *  - If no user exists yet, creates the canonical email user (with a random password the person
 *    never sees; "Forgot password" lets them add email sign-in later) and links to it.
 *
 * It is also where Cloudflare Turnstile is enforced for email sign-ups (PreSignUp_SignUp). The
 * sign-up page sends the Turnstile token as ClientMetadata; sign-ups that arrive without a valid
 * token, including ones sent straight to Cognito or through its hosted page, are refused here.
 * The one exception is the Android app, whose sign-ups carry `client: "app"` metadata instead of a
 * token. Only our API can set it (a direct SignUp call needs the app client's secret, and the hosted
 * page cannot send metadata), and the API sets it only for requests marked `x-client: app`.
 */

/** ClientMetadata value the API sets on sign-ups that come from the Android app. */
export const APP_CLIENT = "app";

export interface CognitoUser {
  username: string;
  status: string | undefined; // CONFIRMED, UNCONFIRMED, EXTERNAL_PROVIDER, ...
  emailVerified: boolean;
}

export interface LinkingIdp {
  findUsersByEmail(userPoolId: string, email: string): Promise<CognitoUser[]>;
  createVerifiedUser(userPoolId: string, email: string, name: string | undefined): Promise<string>;
  deleteUser(userPoolId: string, username: string): Promise<void>;
  linkProvider(userPoolId: string, destinationUsername: string, providerName: string, providerUserId: string): Promise<void>;
}

export interface LinkingOptions {
  /** Providers whose email claim is trusted without an email_verified flag. */
  trustedEmailProviders: string[];
  /**
   * Checks a Turnstile token. Undefined when Turnstile is not set up, in which case email sign-ups
   * are refused (fail closed) instead of waved through.
   */
  verifyTurnstileToken?: (token: string) => Promise<boolean>;
  log?: (msg: string, data?: Record<string, unknown>) => void;
}

/** External usernames look like "Google_1234567890" or "Microsoft_abc..." (provider name, underscore, IdP user id). */
export function parseExternalUsername(userName: string): { providerName: string; providerUserId: string } | null {
  const idx = userName.indexOf("_");
  if (idx <= 0 || idx === userName.length - 1) return null;
  return { providerName: userName.slice(0, idx), providerUserId: userName.slice(idx + 1) };
}

/** Cognito's ListUsers filter syntax has no escaping, so refuse anything that could break out of the quotes. */
export function isSafeEmailForFilter(email: string): boolean {
  return /^[^\s"\\]+@[^\s"\\]+$/.test(email) && email.length <= 254;
}

/** Meets the pool's password policy (upper, lower, digit, >= 12 chars); never shown to anyone. */
export function randomPassword(): string {
  return `Aa1-${randomBytes(24).toString("base64url")}`;
}

export async function handlePreSignUp(
  event: PreSignUpTriggerEvent,
  idp: LinkingIdp,
  opts: LinkingOptions,
): Promise<PreSignUpTriggerEvent> {
  const log = opts.log ?? (() => undefined);

  if (event.triggerSource === "PreSignUp_SignUp") {
    if (event.request.clientMetadata?.client === APP_CLIENT) {
      log("Email sign-up from the Android app: no Turnstile check");
      return event;
    }
    // Cognito shows these messages to the caller as "PreSignUp failed with error <message>." and
    // the API translates them (see errors.ts), so they are codes, not prose.
    if (!opts.verifyTurnstileToken) {
      log("Refusing email sign-up: Turnstile is not set up");
      throw new Error("signup_unavailable");
    }
    const token = event.request.clientMetadata?.turnstileToken;
    if (!token || !(await opts.verifyTurnstileToken(token))) {
      log("Refusing email sign-up: Turnstile check failed", { hasToken: !!token });
      throw new Error("turnstile_failed");
    }
    return event;
  }

  if (event.triggerSource !== "PreSignUp_ExternalProvider") return event;

  const external = parseExternalUsername(event.userName);
  const email = event.request.userAttributes.email?.trim().toLowerCase();
  if (!external || !email || !isSafeEmailForFilter(email)) {
    log("Not linking: missing provider or email", { userName: event.userName });
    return event;
  }
  const verifiedByIdp =
    event.request.userAttributes.email_verified === "true" || opts.trustedEmailProviders.includes(external.providerName);
  if (!verifiedByIdp) {
    log("Not linking: provider did not verify the email", { provider: external.providerName });
    return event;
  }

  const existing = (await idp.findUsersByEmail(event.userPoolId, email)).filter((u) => u.status !== "EXTERNAL_PROVIDER");
  let destination = existing.find((u) => u.status === "CONFIRMED" && u.emailVerified);

  if (!destination) {
    for (const stale of existing) {
      // Never-verified email sign-ups for this address: whoever created them did not prove ownership.
      log("Deleting unverified user that claims this email", { username: stale.username, status: stale.status });
      await idp.deleteUser(event.userPoolId, stale.username);
    }
    const username = await idp.createVerifiedUser(event.userPoolId, email, event.request.userAttributes.name);
    destination = { username, status: "CONFIRMED", emailVerified: true };
  }

  await idp.linkProvider(event.userPoolId, destination.username, external.providerName, external.providerUserId);
  log("Linked identity", { provider: external.providerName, destination: destination.username });
  return event;
}
