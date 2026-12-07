import {
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminLinkProviderForUserCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
  ListUsersCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";
import type { PreSignUpTriggerEvent } from "aws-lambda";
import { handlePreSignUp, randomPassword, type LinkingIdp } from "../auth/linking";
import { TURNSTILE_SIGNUP_ACTION, verifyTurnstile } from "../auth/turnstile";

const cognito = new CognitoIdentityProviderClient({});

const idp: LinkingIdp = {
  async findUsersByEmail(userPoolId, email) {
    const res = await cognito.send(
      new ListUsersCommand({ UserPoolId: userPoolId, Filter: `email = "${email}"`, Limit: 10 }),
    );
    return (res.Users ?? []).map((u) => ({
      username: u.Username ?? "",
      status: u.UserStatus,
      emailVerified: u.Attributes?.find((a) => a.Name === "email_verified")?.Value === "true",
    }));
  },

  async createVerifiedUser(userPoolId, email, name) {
    const res = await cognito.send(
      new AdminCreateUserCommand({
        UserPoolId: userPoolId,
        Username: email,
        MessageAction: "SUPPRESS",
        UserAttributes: [
          { Name: "email", Value: email },
          { Name: "email_verified", Value: "true" },
          ...(name ? [{ Name: "name", Value: name }] : []),
        ],
      }),
    );
    const username = res.User?.Username;
    if (!username) throw new Error("AdminCreateUser returned no username");
    // CONFIRMED status (instead of FORCE_CHANGE_PASSWORD) so "Forgot password" works later.
    await cognito.send(
      new AdminSetUserPasswordCommand({ UserPoolId: userPoolId, Username: username, Password: randomPassword(), Permanent: true }),
    );
    return username;
  },

  async deleteUser(userPoolId, username) {
    await cognito.send(new AdminDeleteUserCommand({ UserPoolId: userPoolId, Username: username }));
  },

  async linkProvider(userPoolId, destinationUsername, providerName, providerUserId) {
    await cognito.send(
      new AdminLinkProviderForUserCommand({
        UserPoolId: userPoolId,
        DestinationUser: { ProviderName: "Cognito", ProviderAttributeValue: destinationUsername },
        SourceUser: {
          ProviderName: providerName,
          ProviderAttributeName: "Cognito_Subject",
          ProviderAttributeValue: providerUserId,
        },
      }),
    );
  },
};

const trustedEmailProviders = (process.env.TRUSTED_EMAIL_PROVIDERS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const log = (msg: string, data?: Record<string, unknown>) => console.log(JSON.stringify({ level: "info", msg, ...data }));

/**
 * Turnstile secret key, read from the stage's Secrets Manager secret (JSON field `turnstileSecretKey`)
 * on first use and kept for the life of the container. It is never placed in an environment
 * variable. Undefined when Turnstile is not set up, which makes email sign-ups fail closed.
 */
const turnstileSecretName = process.env.TURNSTILE_SECRET_NAME;
let turnstileSecret: Promise<string | undefined> | undefined;
function loadTurnstileSecret(): Promise<string | undefined> {
  if (!turnstileSecretName) return Promise.resolve(undefined);
  turnstileSecret ??= new SecretsManagerClient({})
    .send(new GetSecretValueCommand({ SecretId: turnstileSecretName }))
    .then((res) => {
      const value = (JSON.parse(res.SecretString ?? "{}") as { turnstileSecretKey?: string }).turnstileSecretKey;
      if (!value) log("Secret has no turnstileSecretKey field");
      return value || undefined;
    })
    .catch((err: unknown) => {
      turnstileSecret = undefined; // try again on the next sign-up
      log("Could not read the Turnstile secret", { error: String(err) });
      return undefined;
    });
  return turnstileSecret;
}

export const handler = async (event: PreSignUpTriggerEvent) => {
  const secret = await loadTurnstileSecret();
  return handlePreSignUp(event, idp, {
    trustedEmailProviders,
    verifyTurnstileToken: secret
      ? async (token) => {
          const result = await verifyTurnstile({ secret, token, expectedAction: TURNSTILE_SIGNUP_ACTION });
          if (!result.ok) log("Turnstile rejected a sign-up", { reason: result.reason });
          return result.ok;
        }
      : undefined,
    log,
  });
};
