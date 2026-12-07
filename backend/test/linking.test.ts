import type { PreSignUpTriggerEvent } from "aws-lambda";
import { describe, expect, it, vi } from "vitest";
import { handlePreSignUp, isSafeEmailForFilter, parseExternalUsername, randomPassword, type CognitoUser } from "../src/auth/linking";

const POOL = "us-east-1_pool";

function event(overrides: {
  triggerSource?: PreSignUpTriggerEvent["triggerSource"];
  userName?: string;
  attrs?: Record<string, string>;
}): PreSignUpTriggerEvent {
  return {
    version: "1",
    region: "us-east-1",
    userPoolId: POOL,
    triggerSource: overrides.triggerSource ?? "PreSignUp_ExternalProvider",
    userName: overrides.userName ?? "Google_10987",
    callerContext: { awsSdkVersion: "x", clientId: "c" },
    request: { userAttributes: overrides.attrs ?? { email: "Ada@Example.com", email_verified: "true", name: "Ada" } },
    response: { autoConfirmUser: false, autoVerifyEmail: false, autoVerifyPhone: false },
  } as PreSignUpTriggerEvent;
}

function fakeIdp(users: CognitoUser[] = []) {
  return {
    findUsersByEmail: vi.fn().mockResolvedValue(users),
    createVerifiedUser: vi.fn().mockResolvedValue("new-user-uuid"),
    deleteUser: vi.fn().mockResolvedValue(undefined),
    linkProvider: vi.fn().mockResolvedValue(undefined),
  };
}

const opts = { trustedEmailProviders: [] as string[] };

describe("pre sign-up account linking", () => {
  it("links a verified social identity to the existing confirmed user", async () => {
    const idp = fakeIdp([{ username: "existing-uuid", status: "CONFIRMED", emailVerified: true }]);
    await handlePreSignUp(event({}), idp, opts);
    expect(idp.findUsersByEmail).toHaveBeenCalledWith(POOL, "ada@example.com");
    expect(idp.linkProvider).toHaveBeenCalledWith(POOL, "existing-uuid", "Google", "10987");
    expect(idp.createVerifiedUser).not.toHaveBeenCalled();
  });

  it("creates the canonical email user when none exists, then links", async () => {
    const idp = fakeIdp([]);
    await handlePreSignUp(event({}), idp, opts);
    expect(idp.createVerifiedUser).toHaveBeenCalledWith(POOL, "ada@example.com", "Ada");
    expect(idp.linkProvider).toHaveBeenCalledWith(POOL, "new-user-uuid", "Google", "10987");
  });

  it("deletes an unverified user claiming the email instead of linking into it", async () => {
    const idp = fakeIdp([{ username: "squatter", status: "UNCONFIRMED", emailVerified: false }]);
    await handlePreSignUp(event({}), idp, opts);
    expect(idp.deleteUser).toHaveBeenCalledWith(POOL, "squatter");
    expect(idp.linkProvider).toHaveBeenCalledWith(POOL, "new-user-uuid", "Google", "10987");
  });

  it("ignores other federated users with the same email", async () => {
    const idp = fakeIdp([{ username: "Google_1", status: "EXTERNAL_PROVIDER", emailVerified: true }]);
    await handlePreSignUp(event({}), idp, opts);
    expect(idp.deleteUser).not.toHaveBeenCalled();
    expect(idp.createVerifiedUser).toHaveBeenCalled();
  });

  it("does not link when the provider did not verify the email", async () => {
    const idp = fakeIdp([{ username: "existing-uuid", status: "CONFIRMED", emailVerified: true }]);
    await handlePreSignUp(event({ userName: "Microsoft_abc", attrs: { email: "ada@example.com" } }), idp, opts);
    expect(idp.linkProvider).not.toHaveBeenCalled();
  });

  it("links unverified-flag providers only when configured as trusted", async () => {
    const idp = fakeIdp([{ username: "existing-uuid", status: "CONFIRMED", emailVerified: true }]);
    await handlePreSignUp(event({ userName: "Microsoft_abc", attrs: { email: "ada@example.com" } }), idp, {
      trustedEmailProviders: ["Microsoft"],
    });
    expect(idp.linkProvider).toHaveBeenCalledWith(POOL, "existing-uuid", "Microsoft", "abc");
  });

  it("leaves admin-created users alone and never links email sign-ups", async () => {
    const idp = fakeIdp();
    await handlePreSignUp(event({ triggerSource: "PreSignUp_AdminCreateUser", userName: "ada@example.com" }), idp, opts);
    // Email sign-ups are handled by the Turnstile check (see auth-flow.test.ts), not by linking.
    await handlePreSignUp(event({ triggerSource: "PreSignUp_SignUp", userName: "ada@example.com" }), idp, {
      ...opts,
      verifyTurnstileToken: async () => true,
    }).catch(() => undefined);
    expect(idp.findUsersByEmail).not.toHaveBeenCalled();
    expect(idp.linkProvider).not.toHaveBeenCalled();
  });

  it("refuses emails that could break the ListUsers filter", async () => {
    const idp = fakeIdp();
    await handlePreSignUp(event({ attrs: { email: 'x" or email ^= "', email_verified: "true" } }), idp, opts);
    expect(idp.findUsersByEmail).not.toHaveBeenCalled();
  });

  it("parses external usernames and generates policy-compliant passwords", () => {
    expect(parseExternalUsername("SignInWithApple_001.abc_def")).toEqual({
      providerName: "SignInWithApple",
      providerUserId: "001.abc_def",
    });
    expect(parseExternalUsername("nounderscore")).toBeNull();
    expect(isSafeEmailForFilter("a@b.co")).toBe(true);
    const pw = randomPassword();
    expect(pw.length).toBeGreaterThanOrEqual(12);
    expect(pw).toMatch(/[A-Z]/);
    expect(pw).toMatch(/[a-z]/);
    expect(pw).toMatch(/\d/);
  });
});
