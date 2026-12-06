import { CognitoIdentityProviderClient, DescribeUserPoolClientCommand } from "@aws-sdk/client-cognito-identity-provider";
import { CognitoJwtVerifier } from "aws-jwt-verify";
import type { RuntimeConfig } from "../config";

export interface VerifiedIdentity {
  sub: string;
  email: string | null;
  name: string | null;
}

export interface TokenSet {
  idToken: string;
  refreshToken?: string;
}

/** The OAuth operations the auth routes need (an interface so tests can fake Cognito). */
export interface AuthClient {
  exchangeCode(input: { code: string; redirectUri: string; codeVerifier: string }): Promise<TokenSet>;
  verifyIdToken(idToken: string, expectedNonce: string): Promise<VerifiedIdentity>;
  revokeRefreshToken(refreshToken: string): Promise<void>;
}

/**
 * Confidential-client OAuth against Cognito managed login. The client secret is read from
 * Cognito (DescribeUserPoolClient) at cold start, so it never appears in environment
 * variables, the CloudFormation template or source code.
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

  async verifyIdToken(idToken: string, expectedNonce: string): Promise<VerifiedIdentity> {
    const { clientId } = await this.config();
    this.verifier ??= CognitoJwtVerifier.create({ userPoolId: this.userPoolId, tokenUse: "id", clientId });
    const payload = await this.verifier.verify(idToken);
    if (payload.nonce !== expectedNonce) throw new Error("ID token nonce mismatch");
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
}
