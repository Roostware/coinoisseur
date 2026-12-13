import { createHmac } from "node:crypto";
import type { PreSignUpTriggerEvent } from "aws-lambda";
import { describe, expect, it, vi } from "vitest";
import { CognitoAuthClient } from "../src/auth/cognito";
import { AuthFlowError, mapCognitoError } from "../src/auth/errors";
import { handlePreSignUp } from "../src/auth/linking";
import { TURNSTILE_SIGNUP_ACTION, TURNSTILE_VERIFY_URL, verifyTurnstile } from "../src/auth/turnstile";
import { CONFIG } from "./fakes";

describe("verifyTurnstile", () => {
  const input = { secret: "s3cret", token: "tok", expectedAction: TURNSTILE_SIGNUP_ACTION };
  const reply = (body: unknown, ok = true) =>
    vi.fn().mockResolvedValue({ ok, status: ok ? 200 : 500, json: async () => body }) as unknown as typeof fetch;

  it("accepts a token Cloudflare approves for the sign-up action", async () => {
    const fetchFn = reply({ success: true, action: "signup" });
    expect(await verifyTurnstile(input, fetchFn)).toEqual({ ok: true });
    const call = (fetchFn as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(call[0]).toBe(TURNSTILE_VERIFY_URL);
    const sent = new URLSearchParams(call[1].body as URLSearchParams);
    expect(sent.get("secret")).toBe("s3cret");
    expect(sent.get("response")).toBe("tok");
  });

  it("rejects a token Cloudflare refuses, with its reason", async () => {
    const result = await verifyTurnstile(input, reply({ success: false, "error-codes": ["timeout-or-duplicate"] }));
    expect(result).toEqual({ ok: false, reason: "timeout-or-duplicate" });
  });

  it("rejects a token issued for a different widget action", async () => {
    expect(await verifyTurnstile(input, reply({ success: true, action: "login" }))).toEqual({ ok: false, reason: "wrong-action" });
    expect(await verifyTurnstile(input, reply({ success: true }))).toEqual({ ok: false, reason: "wrong-action" });
  });

  it("fails closed when Cloudflare cannot be reached or errors", async () => {
    const down = vi.fn().mockRejectedValue(new Error("network")) as unknown as typeof fetch;
    expect(await verifyTurnstile(input, down)).toEqual({ ok: false, reason: "siteverify-unreachable" });
    expect(await verifyTurnstile(input, reply({}, false))).toEqual({ ok: false, reason: "siteverify-http-500" });
  });

  it("does not call Cloudflare for a missing or oversized token", async () => {
    const fetchFn = reply({ success: true, action: "signup" });
    expect((await verifyTurnstile({ ...input, token: "" }, fetchFn)).ok).toBe(false);
    expect((await verifyTurnstile({ ...input, token: "x".repeat(2049) }, fetchFn)).ok).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe("Turnstile in the pre sign-up trigger", () => {
  const event = (source: PreSignUpTriggerEvent["triggerSource"], clientMetadata?: Record<string, string>) =>
    ({
      version: "1",
      region: "us-east-1",
      userPoolId: "pool",
      triggerSource: source,
      userName: "ada@example.com",
      callerContext: { awsSdkVersion: "x", clientId: "c" },
      request: { userAttributes: { email: "ada@example.com" }, clientMetadata },
      response: { autoConfirmUser: false, autoVerifyEmail: false, autoVerifyPhone: false },
    }) as PreSignUpTriggerEvent;
  const idp = {
    findUsersByEmail: vi.fn(),
    createVerifiedUser: vi.fn(),
    deleteUser: vi.fn(),
    linkProvider: vi.fn(),
  };

  it("lets an email sign-up through when the token verifies", async () => {
    const verify = vi.fn().mockResolvedValue(true);
    const e = event("PreSignUp_SignUp", { turnstileToken: "tok" });
    expect(await handlePreSignUp(e, idp, { trustedEmailProviders: [], verifyTurnstileToken: verify })).toBe(e);
    expect(verify).toHaveBeenCalledWith("tok");
  });

  it("lets the Android app's sign-up through without a token, but only when it says so", async () => {
    const verify = vi.fn();
    const app = event("PreSignUp_SignUp", { client: "app" });
    expect(await handlePreSignUp(app, idp, { trustedEmailProviders: [] })).toBe(app);
    expect(verify).not.toHaveBeenCalled();
    await expect(
      handlePreSignUp(event("PreSignUp_SignUp", { client: "web" }), idp, { trustedEmailProviders: [], verifyTurnstileToken: verify }),
    ).rejects.toThrow("turnstile_failed");
  });

  it("refuses an email sign-up with no token (for instance one sent straight to Cognito)", async () => {
    const verify = vi.fn();
    await expect(
      handlePreSignUp(event("PreSignUp_SignUp"), idp, { trustedEmailProviders: [], verifyTurnstileToken: verify }),
    ).rejects.toThrow("turnstile_failed");
    expect(verify).not.toHaveBeenCalled();
  });

  it("refuses an email sign-up whose token does not verify", async () => {
    await expect(
      handlePreSignUp(event("PreSignUp_SignUp", { turnstileToken: "bad" }), idp, {
        trustedEmailProviders: [],
        verifyTurnstileToken: vi.fn().mockResolvedValue(false),
      }),
    ).rejects.toThrow("turnstile_failed");
  });

  it("refuses every email sign-up when Turnstile is not set up (fail closed)", async () => {
    await expect(
      handlePreSignUp(event("PreSignUp_SignUp", { turnstileToken: "tok" }), idp, { trustedEmailProviders: [] }),
    ).rejects.toThrow("signup_unavailable");
  });

  it("does not ask social sign-ins or admin-created users for a token", async () => {
    const verify = vi.fn();
    const admin = event("PreSignUp_AdminCreateUser");
    expect(await handlePreSignUp(admin, idp, { trustedEmailProviders: [], verifyTurnstileToken: verify })).toBe(admin);
    expect(verify).not.toHaveBeenCalled();
  });
});

describe("mapCognitoError", () => {
  const named = (name: string, message = "") => Object.assign(new Error(message), { name });

  it.each([
    ["NotAuthorizedException", "Incorrect username or password.", "invalid_credentials"],
    ["NotAuthorizedException", "Password attempts exceeded", "too_many_requests"],
    ["UserNotConfirmedException", "User is not confirmed.", "unconfirmed"],
    ["UsernameExistsException", "", "user_exists"],
    ["InvalidPasswordException", "Password did not conform with policy", "invalid_password"],
    ["CodeMismatchException", "", "invalid_code"],
    ["ExpiredCodeException", "", "expired_code"],
    ["LimitExceededException", "", "too_many_requests"],
    ["TooManyRequestsException", "", "too_many_requests"],
    ["PasswordResetRequiredException", "", "password_reset_required"],
    ["UserLambdaValidationException", "PreSignUp failed with error turnstile_failed.", "turnstile_failed"],
    ["UserLambdaValidationException", "PreSignUp failed with error signup_unavailable.", "signup_unavailable"],
    ["SomethingElse", "boom", "unavailable"],
  ])("%s (%s) becomes %s", (name, message, code) => {
    expect(mapCognitoError(named(name, message), "signin").code).toBe(code);
  });

  it("treats an unknown user as a bad login on sign-in but a bad code elsewhere", () => {
    expect(mapCognitoError(named("UserNotFoundException"), "signin").code).toBe("invalid_credentials");
    expect(mapCognitoError(named("UserNotFoundException"), "other").code).toBe("invalid_code");
  });

  it("keeps Cognito's wording out of the message shown to people", () => {
    const err = mapCognitoError(named("InvalidPasswordException", "Password did not conform with policy: Password not long enough"));
    expect(err.message).not.toMatch(/conform|policy/);
    expect(err.detail).toMatch(/conform/); // but the logs have it
  });

  it("passes an AuthFlowError through unchanged", () => {
    const original = new AuthFlowError("invalid_code");
    expect(mapCognitoError(original)).toBe(original);
  });
});

describe("CognitoAuthClient email and password calls", () => {
  const SECRET = "client-secret";
  const hash = (username: string) => createHmac("sha256", SECRET).update(username + CONFIG.clientId).digest("base64");

  function client(handler: (name: string, input: Record<string, unknown>) => unknown) {
    const send = vi.fn(async (command: { constructor: { name: string }; input: Record<string, unknown> }) => {
      if (command.constructor.name === "DescribeUserPoolClientCommand") return { UserPoolClient: { ClientSecret: SECRET } };
      return handler(command.constructor.name, command.input);
    });
    const auth = new CognitoAuthClient("pool", async () => CONFIG, { send } as never);
    return { auth, send };
  }
  const calls = (send: ReturnType<typeof vi.fn>, name: string) =>
    send.mock.calls.map((c) => c[0]).filter((c) => c.constructor.name === name);

  it("signs up with a signed request and hands the Turnstile token to the trigger as metadata", async () => {
    const { auth, send } = client(() => ({ CodeDeliveryDetails: { Destination: "a***@e***.com" } }));
    const res = await auth.signUp({ email: "a@example.com", password: "Pw-12345678ab", name: "Ada", turnstileToken: "tok" });
    expect(res).toEqual({ destination: "a***@e***.com" });
    expect(calls(send, "SignUpCommand")[0].input).toMatchObject({
      ClientId: CONFIG.clientId,
      SecretHash: hash("a@example.com"),
      Username: "a@example.com",
      ClientMetadata: { turnstileToken: "tok" },
      UserAttributes: [
        { Name: "email", Value: "a@example.com" },
        { Name: "name", Value: "Ada" },
      ],
    });
  });

  it("omits the name attribute when none was given", async () => {
    const { auth, send } = client(() => ({}));
    await auth.signUp({ email: "a@example.com", password: "Pw-12345678ab", turnstileToken: "tok" });
    expect((calls(send, "SignUpCommand")[0].input.UserAttributes as unknown[]).length).toBe(1);
  });

  it("surfaces the trigger's refusal as a readable error", async () => {
    const { auth } = client(() => {
      throw Object.assign(new Error("PreSignUp failed with error turnstile_failed."), { name: "UserLambdaValidationException" });
    });
    await expect(auth.signUp({ email: "a@example.com", password: "x", turnstileToken: "bad" })).rejects.toMatchObject({
      code: "turnstile_failed",
    });
  });

  it("signs in with the password flow and returns the tokens", async () => {
    const { auth, send } = client(() => ({ AuthenticationResult: { IdToken: "idt", RefreshToken: "rt" } }));
    expect(await auth.passwordSignIn({ email: "a@example.com", password: "pw" })).toEqual({
      kind: "tokens",
      idToken: "idt",
      refreshToken: "rt",
    });
    expect(calls(send, "InitiateAuthCommand")[0].input).toMatchObject({
      AuthFlow: "USER_PASSWORD_AUTH",
      AuthParameters: { USERNAME: "a@example.com", PASSWORD: "pw", SECRET_HASH: hash("a@example.com") },
    });
  });

  it("answers an authenticator challenge using the internal username Cognito reported", async () => {
    const { auth, send } = client((name) =>
      name === "InitiateAuthCommand"
        ? { ChallengeName: "SOFTWARE_TOKEN_MFA", Session: "sess", ChallengeParameters: { USER_ID_FOR_SRP: "internal-id" } }
        : { AuthenticationResult: { IdToken: "idt" } },
    );
    const first = await auth.passwordSignIn({ email: "a@example.com", password: "pw" });
    expect(first).toEqual({ kind: "mfa", session: "sess", username: "internal-id" });
    await auth.completeMfa({ username: "internal-id", session: "sess", code: "123456" });
    expect(calls(send, "RespondToAuthChallengeCommand")[0].input).toMatchObject({
      Session: "sess",
      ChallengeResponses: { USERNAME: "internal-id", SOFTWARE_TOKEN_MFA_CODE: "123456", SECRET_HASH: hash("internal-id") },
    });
  });

  it("refuses challenges it does not support instead of guessing", async () => {
    const { auth } = client(() => ({ ChallengeName: "NEW_PASSWORD_REQUIRED", Session: "s" }));
    await expect(auth.passwordSignIn({ email: "a@example.com", password: "pw" })).rejects.toMatchObject({
      code: "unsupported_challenge",
    });
  });

  it("confirms sign-up and password reset with signed requests", async () => {
    const { auth, send } = client(() => ({}));
    await auth.confirmSignUp({ email: "a@example.com", code: "123456" });
    await auth.forgotPassword("a@example.com");
    await auth.confirmForgotPassword({ email: "a@example.com", code: "123456", password: "New-pw-123456" });
    for (const name of ["ConfirmSignUpCommand", "ForgotPasswordCommand", "ConfirmForgotPasswordCommand"]) {
      expect(calls(send, name)[0].input).toMatchObject({ SecretHash: hash("a@example.com"), Username: "a@example.com" });
    }
  });

  it("reads the client secret from Cognito once", async () => {
    const { auth, send } = client(() => ({}));
    await auth.forgotPassword("a@example.com");
    await auth.forgotPassword("b@example.com");
    expect(calls(send, "DescribeUserPoolClientCommand")).toHaveLength(1);
  });
});
