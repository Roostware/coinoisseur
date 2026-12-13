import { createHmac } from "node:crypto";
import {
  CognitoIdentityProviderClient,
  ConfirmForgotPasswordCommand,
  ConfirmSignUpCommand,
  DescribeUserPoolClientCommand,
  ForgotPasswordCommand,
  InitiateAuthCommand,
  ResendConfirmationCodeCommand,
  RespondToAuthChallengeCommand,
  SignUpCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { CognitoJwtVerifier } from "aws-jwt-verify";
import type { RuntimeConfig } from "../config";
import { AuthFlowError, mapCognitoError } from "./errors";
import { APP_CLIENT } from "./linking";

export interface VerifiedIdentity {
  sub: string;
  email: string | null;
  name: string | null;
}

export interface TokenSet {
  idToken: string;
  refreshToken?: string;
}

/** Outcome of a password sign-in: tokens, or a second factor is needed first. */
export type PasswordSignInResult =
  | ({ kind: "tokens" } & TokenSet)
  | { kind: "mfa"; session: string; username: string };

/** Everything the auth routes need from Cognito (an interface so tests can fake it). */
export interface AuthClient {
  // Hosted sign-in (Google and other social providers): authorization code flow.
  exchangeCode(input: { code: string; redirectUri: string; codeVerifier: string }): Promise<TokenSet>;
  /** `expectedNonce` is required for the code flow and absent for password sign-in. */
  verifyIdToken(idToken: string, expectedNonce?: string): Promise<VerifiedIdentity>;
  revokeRefreshToken(refreshToken: string): Promise<void>;

  // Email and password. Every method throws AuthFlowError with a stable code.
  /** The Turnstile token travels to the pre sign-up trigger, which is where it is verified. */
  signUp(input: { email: string; password: string; name?: string } & ({ turnstileToken: string } | { app: true })): Promise<{ destination: string | null }>;
  confirmSignUp(input: { email: string; code: string }): Promise<void>;
  resendConfirmation(email: string): Promise<{ destination: string | null }>;
  passwordSignIn(input: { email: string; password: string }): Promise<PasswordSignInResult>;
  completeMfa(input: { username: string; session: string; code: string }): Promise<TokenSet>;
  forgotPassword(email: string): Promise<void>;
  confirmForgotPassword(input: { email: string; code: string; password: string }): Promise<void>;
}

/**
 * Confidential-client auth against Cognito. The client secret is read from Cognito
 * (DescribeUserPoolClient) at cold start, so it never appears in environment
 * variables, the CloudFormation template or source code.
 *
 * Email/password calls go to Cognito's public user-pool API from the server, signed with the
 * client secret (SECRET_HASH), so the browser never talks to Cognito directly.
 */
export class CognitoAuthClient implements AuthClient {
  private secret: Promise<string> | undefined;
  private verifier: ReturnType<typeof CognitoJwtVerifier.create<{ userPoolId: string; tokenUse: "id"; clientId: string }>> | undefined;

  constructor(
    private readonly userPoolId: string,
    private readonly config: () => Promise<RuntimeConfig>,
    private readonly idp = new CognitoIdentityProviderClient({}),
  ) {}

  private async clientSecret(): Promise<string> {
    this.secret ??= (async () => {
      const { clientId } = await this.config();
      const res = await this.idp.send(
        new DescribeUserPoolClientCommand({ UserPoolId: this.userPoolId, ClientId: clientId }),
      );
      const secret = res.UserPoolClient?.ClientSecret;
      if (!secret) throw new Error("Cognito app client has no secret");
      return secret;
    })().catch((err: unknown) => {
      this.secret = undefined;
      throw err;
    });
    return this.secret;
  }

  private async basicAuth(): Promise<string> {
    const { clientId } = await this.config();
    const secret = await this.clientSecret();
    // RFC 6749 §2.3.1: form-encode the id and secret before base64.
    return "Basic " + Buffer.from(`${encodeURIComponent(clientId)}:${encodeURIComponent(secret)}`).toString("base64");
  }

  /** HMAC that proves the call comes from the holder of the client secret (required for confidential clients). */
  private async secretHash(username: string): Promise<string> {
    const { clientId } = await this.config();
    return createHmac("sha256", await this.clientSecret()).update(username + clientId).digest("base64");
  }

  async exchangeCode(input: { code: string; redirectUri: string; codeVerifier: string }): Promise<TokenSet> {
    const { cognitoDomain, clientId } = await this.config();
    const res = await fetch(`${cognitoDomain}/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", authorization: await this.basicAuth() },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: clientId,
        code: input.code,
        redirect_uri: input.redirectUri,
        code_verifier: input.codeVerifier,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Token exchange failed with HTTP ${res.status}`);
    const body = (await res.json()) as { id_token?: string; refresh_token?: string };
    if (!body.id_token) throw new Error("Token response had no id_token");
    return { idToken: body.id_token, refreshToken: body.refresh_token };
  }

  async verifyIdToken(idToken: string, expectedNonce?: string): Promise<VerifiedIdentity> {
    const { clientId } = await this.config();
    this.verifier ??= CognitoJwtVerifier.create({ userPoolId: this.userPoolId, tokenUse: "id", clientId });
    const payload = await this.verifier.verify(idToken);
    if (expectedNonce !== undefined && payload.nonce !== expectedNonce) throw new Error("ID token nonce mismatch");
    const str = (v: unknown) => (typeof v === "string" && v.length > 0 ? v : null);
    const given = str(payload.given_name);
    const family = str(payload.family_name);
    return {
      sub: payload.sub,
      email: str(payload.email),
      name: str(payload.name) ?? ([given, family].filter(Boolean).join(" ") || null),
    };
  }

  async revokeRefreshToken(refreshToken: string): Promise<void> {
    const { cognitoDomain, clientId } = await this.config();
    await fetch(`${cognitoDomain}/oauth2/revoke`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", authorization: await this.basicAuth() },
      body: new URLSearchParams({ token: refreshToken, client_id: clientId }),
      signal: AbortSignal.timeout(5000),
    });
  }

  // ---------------------------------------------------------------- email and password

  /** Run a Cognito call, turning any SDK exception into an AuthFlowError. */
  private async call<T>(fn: () => Promise<T>, context: "signin" | "other" = "other"): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      throw mapCognitoError(err, context);
    }
  }

  async signUp(input: { email: string; password: string; name?: string } & ({ turnstileToken: string } | { app: true })) {
    const { clientId } = await this.config();
    const res = await this.call(async () =>
      this.idp.send(
        new SignUpCommand({
          ClientId: clientId,
          SecretHash: await this.secretHash(input.email),
          Username: input.email,
          Password: input.password,
          UserAttributes: [
            { Name: "email", Value: input.email },
            ...(input.name ? [{ Name: "name", Value: input.name }] : []),
          ],
          // Read by the pre sign-up trigger, which is where the Turnstile check happens (the app is
          // exempt and says so instead of sending a token).
          ClientMetadata: "app" in input ? { client: APP_CLIENT } : { turnstileToken: input.turnstileToken },
        }),
      ),
    );
    return { destination: res.CodeDeliveryDetails?.Destination ?? null };
  }

  async confirmSignUp(input: { email: string; code: string }) {
    const { clientId } = await this.config();
    await this.call(async () =>
      this.idp.send(
        new ConfirmSignUpCommand({
          ClientId: clientId,
          SecretHash: await this.secretHash(input.email),
          Username: input.email,
          ConfirmationCode: input.code,
        }),
      ),
    );
  }

  async resendConfirmation(email: string) {
    const { clientId } = await this.config();
    const res = await this.call(async () =>
      this.idp.send(
        new ResendConfirmationCodeCommand({
          ClientId: clientId,
          SecretHash: await this.secretHash(email),
          Username: email,
        }),
      ),
    );
    return { destination: res.CodeDeliveryDetails?.Destination ?? null };
  }

  async passwordSignIn(input: { email: string; password: string }): Promise<PasswordSignInResult> {
    const { clientId } = await this.config();
    const res = await this.call(
      async () =>
        this.idp.send(
          new InitiateAuthCommand({
            ClientId: clientId,
            AuthFlow: "USER_PASSWORD_AUTH",
            AuthParameters: {
              USERNAME: input.email,
              PASSWORD: input.password,
              SECRET_HASH: await this.secretHash(input.email),
            },
          }),
        ),
      "signin",
    );
    if (res.AuthenticationResult?.IdToken) {
      return { kind: "tokens", idToken: res.AuthenticationResult.IdToken, refreshToken: res.AuthenticationResult.RefreshToken };
    }
    if (res.ChallengeName === "SOFTWARE_TOKEN_MFA" && res.Session) {
      // Later calls must use the internal username, which Cognito reports here.
      return { kind: "mfa", session: res.Session, username: res.ChallengeParameters?.USER_ID_FOR_SRP ?? input.email };
    }
    throw new AuthFlowError("unsupported_challenge", `Challenge ${res.ChallengeName ?? "none"}`);
  }

  async completeMfa(input: { username: string; session: string; code: string }): Promise<TokenSet> {
    const { clientId } = await this.config();
    const res = await this.call(async () =>
      this.idp.send(
        new RespondToAuthChallengeCommand({
          ClientId: clientId,
          ChallengeName: "SOFTWARE_TOKEN_MFA",
          Session: input.session,
          ChallengeResponses: {
            USERNAME: input.username,
            SOFTWARE_TOKEN_MFA_CODE: input.code,
            SECRET_HASH: await this.secretHash(input.username),
          },
        }),
      ),
    );
    if (!res.AuthenticationResult?.IdToken) throw new AuthFlowError("unsupported_challenge", `Challenge ${res.ChallengeName ?? "none"}`);
    return { idToken: res.AuthenticationResult.IdToken, refreshToken: res.AuthenticationResult.RefreshToken };
  }

  async forgotPassword(email: string) {
    const { clientId } = await this.config();
    await this.call(async () =>
      this.idp.send(new ForgotPasswordCommand({ ClientId: clientId, SecretHash: await this.secretHash(email), Username: email })),
    );
  }

  async confirmForgotPassword(input: { email: string; code: string; password: string }) {
    const { clientId } = await this.config();
    await this.call(async () =>
      this.idp.send(
        new ConfirmForgotPasswordCommand({
          ClientId: clientId,
          SecretHash: await this.secretHash(input.email),
          Username: input.email,
          ConfirmationCode: input.code,
          Password: input.password,
        }),
      ),
    );
  }
}
