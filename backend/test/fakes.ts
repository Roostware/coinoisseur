import { vi } from "vitest";
import type { AppDeps, AppRepo } from "../src/app";
import type { AuthClient } from "../src/auth/cognito";
import type { RuntimeConfig } from "../src/config";
import type { HandoffRecord, KvStore, MfaChallengeRecord, OAuthStateRecord, SessionRecord } from "../src/lib/kv";
import type { ReceiptStorage } from "../src/lib/storage";

export class MemoryKv implements KvStore {
  sessions = new Map<string, SessionRecord>();
  states = new Map<string, OAuthStateRecord>();
  scans = new Map<string, number>();
  mfa = new Map<string, MfaChallengeRecord>();
  handoffs = new Map<string, HandoffRecord>();

  async putSession(hash: string, s: SessionRecord) {
    this.sessions.set(hash, s);
  }
  async getSession(hash: string) {
    const s = this.sessions.get(hash);
    return s && s.expiresAt > Date.now() / 1000 ? s : null;
  }
  async deleteSession(hash: string) {
    this.sessions.delete(hash);
  }
  async putOAuthState(state: string, r: OAuthStateRecord) {
    this.states.set(state, r);
  }
  async takeOAuthState(state: string) {
    const r = this.states.get(state) ?? null;
    this.states.delete(state);
    return r;
  }
  async putHandoff(hash: string, r: HandoffRecord) {
    this.handoffs.set(hash, r);
  }
  async takeHandoff(hash: string) {
    const r = this.handoffs.get(hash) ?? null;
    this.handoffs.delete(hash);
    return r;
  }
  async putMfaChallenge(id: string, r: MfaChallengeRecord) {
    this.mfa.set(id, r);
  }
  async getMfaChallenge(id: string) {
    const r = this.mfa.get(id);
    return r && r.expiresAt > Date.now() / 1000 ? r : null;
  }
  async deleteMfaChallenge(id: string) {
    this.mfa.delete(id);
  }
  async tryConsumeScan(userId: string, day: string, limit: number) {
    const key = `${userId}#${day}`;
    const n = this.scans.get(key) ?? 0;
    if (n >= limit) return false;
    this.scans.set(key, n + 1);
    return true;
  }
}

export const CONFIG: RuntimeConfig = {
  appOrigin: "https://app.example.com",
  cognitoDomain: "https://login.example.com",
  clientId: "client123",
  localDevOrigin: "http://localhost:3000",
  providers: ["Google"],
  turnstileSiteKey: "site-key",
};

export const ORIGIN_VERIFY = "verify-secret";
export const USER_ID = "11111111-1111-4111-8111-111111111111";
export const OTHER_USER_ID = "22222222-2222-4222-8222-222222222222";

export function fakeRepo(): { [K in keyof AppRepo]: ReturnType<typeof vi.fn> } {
  return {
    upsertUser: vi.fn().mockResolvedValue(undefined),
    listCategories: vi.fn().mockResolvedValue([]),
    createCategory: vi.fn(),
    updateCategory: vi.fn(),
    deleteCategory: vi.fn(),
    categoryExists: vi.fn().mockResolvedValue(true),
    createReceipt: vi.fn().mockResolvedValue(undefined),
    listReceipts: vi.fn().mockResolvedValue([]),
    getReceipt: vi.fn().mockResolvedValue(null),
    updateReceipt: vi.fn().mockResolvedValue(true),
    deleteReceipt: vi.fn().mockResolvedValue(null),
    monthSummary: vi.fn(),
  };
}

export function fakeStorage(): { [K in keyof ReceiptStorage]: ReturnType<typeof vi.fn> } {
  return {
    createUpload: vi.fn().mockResolvedValue({ url: "https://bucket.s3.amazonaws.com/", fields: { key: "k" } }),
    viewUrl: vi.fn().mockResolvedValue("https://bucket.s3.amazonaws.com/view"),
    delete: vi.fn().mockResolvedValue(undefined),
    read: vi.fn(),
  };
}

export function fakeAuth(): { [K in keyof AuthClient]: ReturnType<typeof vi.fn> } {
  return {
    exchangeCode: vi.fn().mockResolvedValue({ idToken: "id-token", refreshToken: "refresh-token" }),
    verifyIdToken: vi.fn().mockResolvedValue({ sub: USER_ID, email: "a@example.com", name: "Ada" }),
    revokeRefreshToken: vi.fn().mockResolvedValue(undefined),
    signUp: vi.fn().mockResolvedValue({ destination: "a***@e***.com" }),
    confirmSignUp: vi.fn().mockResolvedValue(undefined),
    resendConfirmation: vi.fn().mockResolvedValue({ destination: "a***@e***.com" }),
    passwordSignIn: vi.fn().mockResolvedValue({ kind: "tokens", idToken: "id-token", refreshToken: "refresh-token" }),
    completeMfa: vi.fn().mockResolvedValue({ idToken: "id-token", refreshToken: "refresh-token" }),
    forgotPassword: vi.fn().mockResolvedValue(undefined),
    confirmForgotPassword: vi.fn().mockResolvedValue(undefined),
  };
}

export function makeDeps(overrides: Partial<AppDeps> = {}) {
  const kv = new MemoryKv();
  const repo = fakeRepo();
  const storage = fakeStorage();
  const auth = fakeAuth();
  const deps: AppDeps = {
    kv,
    repo: repo as unknown as AppRepo,
    storage: storage as unknown as ReceiptStorage,
    auth: auth as unknown as AuthClient,
    config: async () => CONFIG,
    originVerify: ORIGIN_VERIFY,
    dailyScanLimit: 2,
    ...overrides,
  };
  return { deps, kv, repo, storage, auth };
}
