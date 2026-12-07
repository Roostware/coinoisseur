/**
 * Errors from the email/password flows, in the app's own words. Cognito's exception names and
 * messages are translated here once, so the API returns a stable `error` code and a message that
 * is safe and sensible to show on the page.
 */

export type AuthErrorCode =
  | "invalid_credentials"
  | "unconfirmed"
  | "user_exists"
  | "invalid_password"
  | "invalid_code"
  | "expired_code"
  | "too_many_requests"
  | "turnstile_failed"
  | "signup_unavailable"
  | "password_reset_required"
  | "challenge_expired"
  | "unsupported_challenge"
  | "unavailable";

const MESSAGES: Record<AuthErrorCode, string> = {
  invalid_credentials: "That email and password don't match. Check them and try again, or reset your password.",
  unconfirmed: "Your email isn't verified yet.",
  user_exists: "An account with this email already exists. Sign in, or reset your password if you've forgotten it.",
  invalid_password: "Use at least 12 characters, with an uppercase letter, a lowercase letter and a number.",
  invalid_code: "That code isn't right. Check it and try again.",
  expired_code: "That code has expired. Request a new one.",
  too_many_requests: "Too many attempts. Wait a few minutes and try again.",
  turnstile_failed: "We couldn't confirm you're human. Run the check again and resubmit.",
  signup_unavailable: "Email sign-up isn't available right now. Continue with Google, or try again later.",
  password_reset_required: "You need to reset your password before you can sign in.",
  challenge_expired: "That sign-in took too long. Start again.",
  unsupported_challenge: "This account needs a sign-in step we don't support yet. Contact support.",
  unavailable: "Something went wrong on our side. Try again in a moment.",
};

const STATUS: Record<AuthErrorCode, 400 | 401 | 403 | 429 | 502> = {
  invalid_credentials: 401,
  unconfirmed: 403,
  user_exists: 400,
  invalid_password: 400,
  invalid_code: 400,
  expired_code: 400,
  too_many_requests: 429,
  turnstile_failed: 400,
  signup_unavailable: 400,
  password_reset_required: 400,
  challenge_expired: 400,
  unsupported_challenge: 400,
  unavailable: 502,
};

export class AuthFlowError extends Error {
  constructor(
    readonly code: AuthErrorCode,
    /** Technical detail for the logs only; never sent to the browser. */
    readonly detail?: string,
  ) {
    super(MESSAGES[code]);
  }
  get status() {
    return STATUS[this.code];
  }
}

/** Translate an exception thrown by the Cognito SDK. `context` narrows ambiguous cases. */
export function mapCognitoError(err: unknown, context: "signin" | "other" = "other"): AuthFlowError {
  if (err instanceof AuthFlowError) return err;
  const e = err as { name?: string; message?: string };
  const name = e?.name ?? "";
  const message = e?.message ?? "";
  const detail = `${name}: ${message}`.slice(0, 300);
  switch (name) {
    case "NotAuthorizedException":
      return new AuthFlowError(/attempts exceeded/i.test(message) ? "too_many_requests" : "invalid_credentials", detail);
    case "UserNotFoundException":
      return new AuthFlowError(context === "signin" ? "invalid_credentials" : "invalid_code", detail);
    case "UserNotConfirmedException":
      return new AuthFlowError("unconfirmed", detail);
    case "UsernameExistsException":
      return new AuthFlowError("user_exists", detail);
    case "InvalidPasswordException":
      return new AuthFlowError("invalid_password", detail);
    case "CodeMismatchException":
      return new AuthFlowError("invalid_code", detail);
    case "ExpiredCodeException":
      return new AuthFlowError("expired_code", detail);
    case "LimitExceededException":
    case "TooManyRequestsException":
    case "TooManyFailedAttemptsException":
      return new AuthFlowError("too_many_requests", detail);
    case "PasswordResetRequiredException":
      return new AuthFlowError("password_reset_required", detail);
    case "UserLambdaValidationException":
      // Our pre sign-up trigger throws these codes (see linking.ts); Cognito wraps them in its message.
      if (/turnstile_failed/.test(message)) return new AuthFlowError("turnstile_failed", detail);
      return new AuthFlowError("signup_unavailable", detail);
    case "InvalidParameterException":
      return new AuthFlowError("invalid_code", detail);
    default:
      return new AuthFlowError("unavailable", detail);
  }
}
