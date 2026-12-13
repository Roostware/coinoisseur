import { ConditionalCheckFailedException, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";

/**
 * Small key-value table (DynamoDB, on-demand, TTL on `expiresAt`) holding:
 *   session#<sha256(token)>   server-side sessions
 *   oauth#<state>             in-flight sign-in attempts (PKCE verifier, redirect URI)
 *   mfa#<id>                  password sign-ins waiting for an authenticator code
 *   scan#<userId>#<day>       daily receipt-scan counters
 * Only hashes of session tokens are stored, so a table leak does not expose live sessions.
 */

export interface SessionRecord {
  userId: string;
  email: string | null;
  name: string | null;
  createdAt: number; // epoch seconds
  expiresAt: number; // epoch seconds
}

export interface OAuthStateRecord {
  codeVerifier: string;
  nonce: string;
  redirectUri: string;
  /** Origin the user started from; they are sent back there after sign-in. */
  returnOrigin: string;
  /** Identity provider requested, if any (used to retry once after account linking). */
  provider?: string;
  /** True when this attempt is already the automatic retry. */
  retried?: boolean;
  /** Set for native-app sign-ins: the S256 challenge of the app's PKCE verifier. */
  appChallenge?: string;
  expiresAt: number;
}

/** A finished native-app sign-in waiting to be exchanged (once) for its session token. */
export interface HandoffRecord {
  token: string;
  appChallenge: string;
  expiresAt: number;
}

/** A password sign-in paused for a second factor. Cognito's own session string stays on the server. */
export interface MfaChallengeRecord {
  /** Cognito's internal username, needed to answer the challenge. */
  username: string;
  session: string;
  expiresAt: number;
}

export interface KvStore {
  putSession(hash: string, session: SessionRecord): Promise<void>;
  getSession(hash: string): Promise<SessionRecord | null>;
  deleteSession(hash: string): Promise<void>;
  putOAuthState(state: string, record: OAuthStateRecord): Promise<void>;
  /** Reads and deletes in one step so a state value can be used only once. */
  takeOAuthState(state: string): Promise<OAuthStateRecord | null>;
  putHandoff(codeHash: string, record: HandoffRecord): Promise<void>;
  /** Reads and deletes in one step so a handoff code can be used only once. */
  takeHandoff(codeHash: string): Promise<HandoffRecord | null>;
  putMfaChallenge(id: string, record: MfaChallengeRecord): Promise<void>;
  /** Reads without deleting, so a mistyped code can be retried until the challenge expires. */
  getMfaChallenge(id: string): Promise<MfaChallengeRecord | null>;
  deleteMfaChallenge(id: string): Promise<void>;
  /** Increments today's counter; returns false (without incrementing) once `limit` is reached. */
  tryConsumeScan(userId: string, day: string, limit: number): Promise<boolean>;
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

export class DynamoKvStore implements KvStore {
  private readonly doc: DynamoDBDocumentClient;

  constructor(private readonly table: string, client = new DynamoDBClient({})) {
    this.doc = DynamoDBDocumentClient.from(client);
  }

  async putSession(hash: string, session: SessionRecord): Promise<void> {
    await this.doc.send(new PutCommand({ TableName: this.table, Item: { pk: `session#${hash}`, ...session } }));
  }

  async getSession(hash: string): Promise<SessionRecord | null> {
    const res = await this.doc.send(
      new GetCommand({ TableName: this.table, Key: { pk: `session#${hash}` }, ConsistentRead: true }),
    );
    const item = res.Item as (SessionRecord & { pk: string }) | undefined;
    // TTL deletion is lazy (can lag by hours), so check expiry explicitly.
    if (!item || item.expiresAt <= nowSeconds()) return null;
    return {
      userId: item.userId,
      email: item.email ?? null,
      name: item.name ?? null,
      createdAt: item.createdAt,
      expiresAt: item.expiresAt,
    };
  }

  async deleteSession(hash: string): Promise<void> {
    await this.doc.send(new DeleteCommand({ TableName: this.table, Key: { pk: `session#${hash}` } }));
  }

  async putOAuthState(state: string, record: OAuthStateRecord): Promise<void> {
    await this.doc.send(new PutCommand({ TableName: this.table, Item: { pk: `oauth#${state}`, ...record } }));
  }

  async takeOAuthState(state: string): Promise<OAuthStateRecord | null> {
    const res = await this.doc.send(
      new DeleteCommand({ TableName: this.table, Key: { pk: `oauth#${state}` }, ReturnValues: "ALL_OLD" }),
    );
    const item = res.Attributes as (OAuthStateRecord & { pk: string }) | undefined;
    if (!item || item.expiresAt <= nowSeconds()) return null;
    return {
      codeVerifier: item.codeVerifier,
      nonce: item.nonce,
      redirectUri: item.redirectUri,
      returnOrigin: item.returnOrigin,
      provider: item.provider,
      retried: item.retried,
      appChallenge: item.appChallenge,
      expiresAt: item.expiresAt,
    };
  }

  async putHandoff(codeHash: string, record: HandoffRecord): Promise<void> {
    await this.doc.send(new PutCommand({ TableName: this.table, Item: { pk: `handoff#${codeHash}`, ...record } }));
  }

  async takeHandoff(codeHash: string): Promise<HandoffRecord | null> {
    const res = await this.doc.send(
      new DeleteCommand({ TableName: this.table, Key: { pk: `handoff#${codeHash}` }, ReturnValues: "ALL_OLD" }),
    );
    const item = res.Attributes as (HandoffRecord & { pk: string }) | undefined;
    if (!item || item.expiresAt <= nowSeconds()) return null;
    return { token: item.token, appChallenge: item.appChallenge, expiresAt: item.expiresAt };
  }

  async putMfaChallenge(id: string, record: MfaChallengeRecord): Promise<void> {
    await this.doc.send(new PutCommand({ TableName: this.table, Item: { pk: `mfa#${id}`, ...record } }));
  }

  async getMfaChallenge(id: string): Promise<MfaChallengeRecord | null> {
    const res = await this.doc.send(
      new GetCommand({ TableName: this.table, Key: { pk: `mfa#${id}` }, ConsistentRead: true }),
    );
    const item = res.Item as (MfaChallengeRecord & { pk: string }) | undefined;
    if (!item || item.expiresAt <= nowSeconds()) return null;
    return { username: item.username, session: item.session, expiresAt: item.expiresAt };
  }

  async deleteMfaChallenge(id: string): Promise<void> {
    await this.doc.send(new DeleteCommand({ TableName: this.table, Key: { pk: `mfa#${id}` } }));
  }

  async tryConsumeScan(userId: string, day: string, limit: number): Promise<boolean> {
    try {
      await this.doc.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { pk: `scan#${userId}#${day}` },
          UpdateExpression: "ADD #count :one SET expiresAt = if_not_exists(expiresAt, :exp)",
          ConditionExpression: "attribute_not_exists(#count) OR #count < :limit",
          ExpressionAttributeNames: { "#count": "count" },
          ExpressionAttributeValues: { ":one": 1, ":limit": limit, ":exp": nowSeconds() + 2 * 86400 },
        }),
      );
      return true;
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) return false;
      throw err;
    }
  }
}
