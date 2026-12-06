import {
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminLinkProviderForUserCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
  ListUsersCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import type { PreSignUpTriggerEvent } from "aws-lambda";
import { handlePreSignUp, randomPassword, type LinkingIdp } from "../auth/linking";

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

export const handler = (event: PreSignUpTriggerEvent) =>
  handlePreSignUp(event, idp, {
    trustedEmailProviders,
    log: (msg, data) => console.log(JSON.stringify({ level: "info", msg, ...data })),
  });
