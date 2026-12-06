import { DsqlSigner } from "@aws-sdk/dsql-signer";
import pg from "pg";

// Return DATE columns as 'YYYY-MM-DD' strings (not JS Dates shifted by time zone)
// and BIGINT cents as numbers (safe: cents stay far below 2^53).
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v));
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (v) => Number(v));

export interface Queryable {
  query<T extends object = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface Db extends Queryable {
  /** Runs `fn` in a transaction, retrying on DSQL optimistic-concurrency conflicts. */
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
}

export interface DsqlOptions {
  endpoint: string;
  region: string;
  /** "admin" uses DbConnectAdmin; any other role uses DbConnect (mapped to an IAM role). */
  user: string;
}

// DSQL closes connections after 1 hour; reconnect well before that.
const MAX_CONNECTION_AGE_MS = 50 * 60 * 1000;
const MAX_TX_ATTEMPTS = 3;

/** One connection per Lambda container: Lambda handles one request at a time per container. */
export class DsqlDb implements Db {
  private client: pg.Client | undefined;
  private connectedAt = 0;
  private connecting: Promise<pg.Client> | undefined;

  constructor(private readonly opts: DsqlOptions) {}

  private async connect(): Promise<pg.Client> {
    if (this.client && Date.now() - this.connectedAt < MAX_CONNECTION_AGE_MS) return this.client;
    if (this.connecting) return this.connecting;
    this.connecting = (async () => {
      await this.close();
      const signer = new DsqlSigner({ hostname: this.opts.endpoint, region: this.opts.region });
      const password =
        this.opts.user === "admin"
          ? await signer.getDbConnectAdminAuthToken()
          : await signer.getDbConnectAuthToken();
      const client = new pg.Client({
        host: this.opts.endpoint,
        port: 5432,
        user: this.opts.user,
        database: "postgres",
        password,
        ssl: { rejectUnauthorized: true },
        connectionTimeoutMillis: 10_000,
      });
      client.on("error", () => {
        // Drop broken connections; the next query reconnects.
        if (this.client === client) this.client = undefined;
      });
      await client.connect();
      this.client = client;
      this.connectedAt = Date.now();
      return client;
    })();
    try {
      return await this.connecting;
    } finally {
      this.connecting = undefined;
    }
  }

  async close(): Promise<void> {
    const c = this.client;
    this.client = undefined;
    if (c) await c.end().catch(() => undefined);
  }

  async query<T extends object = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const client = await this.connect();
    const res = await client.query(sql, params);
    return res.rows as T[];
  }

  async tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      const client = await this.connect();
      const q: Queryable = {
        query: async <R extends object>(sql: string, params: unknown[] = []) =>
          (await client.query(sql, params)).rows as R[],
      };
      try {
        await client.query("BEGIN");
        const result = await fn(q);
        await client.query("COMMIT");
        return result;
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        if (attempt < MAX_TX_ATTEMPTS && isConcurrencyConflict(err)) {
          await new Promise((r) => setTimeout(r, 25 * 2 ** attempt + Math.random() * 25));
          continue;
        }
        throw err;
      }
    }
  }
}

/** DSQL reports optimistic-concurrency conflicts as SQLSTATE 40001 (serialization_failure). */
export function isConcurrencyConflict(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "40001";
}
