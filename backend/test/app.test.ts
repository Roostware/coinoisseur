import { beforeEach, describe, expect, it } from "vitest";
import { createApp, CSRF_HEADER, ORIGIN_VERIFY_HEADER } from "../src/app";
import { OAUTH_STATE_COOKIE, SESSION_COOKIE } from "../src/lib/cookies";
import { sha256Base64Url } from "../src/lib/crypto";
import { CONFIG, makeDeps, ORIGIN_VERIFY, OTHER_USER_ID, USER_ID } from "./fakes";

const RECEIPT_ID = "33333333-3333-4333-8333-333333333333";

function setup() {
  const ctx = makeDeps();
  const app = createApp(ctx.deps);
  const request = (path: string, init: RequestInit & { cookie?: string } = {}) => {
    const headers = new Headers(init.headers);
    if (!headers.has(ORIGIN_VERIFY_HEADER)) headers.set(ORIGIN_VERIFY_HEADER, ORIGIN_VERIFY);
    if (init.cookie) headers.set("cookie", init.cookie);
    return app.request(path, { ...init, headers });
  };
  return { ...ctx, app, request };
}

async function signIn(ctx: ReturnType<typeof setup>, userId = USER_ID): Promise<string> {
  const token = `token-${userId}`;
  await ctx.kv.putSession(sha256Base64Url(token), {
    userId,
    email: null,
    name: null,
    createdAt: 0,
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
  });
  return `${SESSION_COOKIE}=${token}`;
}

function setCookies(res: Response): string[] {
  return res.headers.getSetCookie();
}

describe("origin verification", () => {
  it("rejects requests that did not come through CloudFront", async () => {
    const ctx = setup();
    const res = await ctx.request("/auth/me", { headers: { [ORIGIN_VERIFY_HEADER]: "wrong" } });
    expect(res.status).toBe(403);
  });
});

describe("sign-in flow", () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup();
  });

  it("redirects to Cognito with PKCE, state and nonce, and sets a state cookie", async () => {
    const res = await ctx.request("/auth/login?provider=Google");
    expect(res.status).toBe(302);
    const location = new URL(res.headers.get("location")!);
    expect(location.origin + location.pathname).toBe(`${CONFIG.cognitoDomain}/oauth2/authorize`);
    expect(location.searchParams.get("identity_provider")).toBe("Google");
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(location.searchParams.get("redirect_uri")).toBe(`${CONFIG.appOrigin}/auth/callback`);
    const state = location.searchParams.get("state")!;
    expect(ctx.kv.states.get(state)?.redirectUri).toBe(`${CONFIG.appOrigin}/auth/callback`);
    const cookie = setCookies(res).find((c) => c.startsWith(OAUTH_STATE_COOKIE))!;
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
  });

  it("uses the local dev origin only when asked and configured", async () => {
    const res = await ctx.request("/auth/login?local=1");
    const location = new URL(res.headers.get("location")!);
    expect(location.searchParams.get("redirect_uri")).toBe("http://localhost:3000/auth/callback");
    expect(location.searchParams.has("identity_provider")).toBe(false);
  });

  it("rejects unknown providers", async () => {
    const res = await ctx.request("/auth/login?provider=Evil");
    expect(res.status).toBe(400);
  });

  it("completes the callback: creates a session cookie and revokes Cognito's refresh token", async () => {
    const login = await ctx.request("/auth/login");
    const state = new URL(login.headers.get("location")!).searchParams.get("state")!;
    const res = await ctx.request(`/auth/callback?code=abc&state=${state}`, {
      cookie: `${OAUTH_STATE_COOKIE}=${state}`,
    });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(`${CONFIG.appOrigin}/dashboard/`);
    const session = setCookies(res).find((c) => c.startsWith(`${SESSION_COOKIE}=`))!;
    expect(session).toMatch(/HttpOnly; Secure; SameSite=Lax/);
    expect(ctx.kv.sessions.size).toBe(1);
    // Only the hash of the token is stored.
    const token = decodeURIComponent(session.split(";")[0]!.split("=")[1]!);
    expect(ctx.kv.sessions.has(sha256Base64Url(token))).toBe(true);
    expect(ctx.kv.sessions.has(token)).toBe(false);
    expect(ctx.auth.exchangeCode).toHaveBeenCalledWith(
      expect.objectContaining({ code: "abc", redirectUri: `${CONFIG.appOrigin}/auth/callback` }),
    );
    expect(ctx.auth.revokeRefreshToken).toHaveBeenCalledWith("refresh-token");
    expect(ctx.repo.upsertUser).toHaveBeenCalledWith({ id: USER_ID, email: "a@example.com", name: "Ada" });
    // State is single-use.
    expect(ctx.kv.states.has(state)).toBe(false);
  });

  it("rejects a callback whose state does not match the browser's cookie", async () => {
    const login = await ctx.request("/auth/login");
    const state = new URL(login.headers.get("location")!).searchParams.get("state")!;
    const res = await ctx.request(`/auth/callback?code=abc&state=${state}`, {
      cookie: `${OAUTH_STATE_COOKIE}=someone-elses-state`,
    });
    expect(res.headers.get("location")).toBe("/?authError=invalid_state");
    expect(ctx.auth.exchangeCode).not.toHaveBeenCalled();
    expect(ctx.kv.sessions.size).toBe(0);
  });

  it("retries sign-in once when Cognito reports the just-linked account already exists", async () => {
    const login = await ctx.request("/auth/login?provider=Google");
    const state = new URL(login.headers.get("location")!).searchParams.get("state")!;
    const linkedError = (s: string) =>
      ctx.request(
        `/auth/callback?error=invalid_request&error_description=${encodeURIComponent(
          "Already found an entry for username Google_123 ",
        )}&state=${s}`,
        { cookie: `${OAUTH_STATE_COOKIE}=${s}` },
      );
    const res = await linkedError(state);
    expect(res.headers.get("location")).toBe("/auth/login?provider=Google&retry=1");

    // The retry attempt is marked, so a second failure does not loop.
    const retry = await ctx.request("/auth/login?provider=Google&retry=1");
    const retryState = new URL(retry.headers.get("location")!).searchParams.get("state")!;
    expect(ctx.kv.states.get(retryState)?.retried).toBe(true);
    const second = await linkedError(retryState);
    expect(second.headers.get("location")).toBe("/?authError=invalid_request");
  });

  it("does not create a session when token verification fails", async () => {
    ctx.auth.verifyIdToken.mockRejectedValueOnce(new Error("bad nonce"));
    const login = await ctx.request("/auth/login");
    const state = new URL(login.headers.get("location")!).searchParams.get("state")!;
    const res = await ctx.request(`/auth/callback?code=abc&state=${state}`, {
      cookie: `${OAUTH_STATE_COOKIE}=${state}`,
    });
    expect(res.headers.get("location")).toBe("/?authError=signin_failed");
    expect(ctx.kv.sessions.size).toBe(0);
  });

  it("returns the user from /auth/me and 401 without a session", async () => {
    expect((await ctx.request("/auth/me")).status).toBe(401);
    const cookie = await signIn(ctx);
    const res = await ctx.request("/auth/me", { cookie });
    expect(await res.json()).toEqual({ user: { id: USER_ID, email: null, name: null } });
  });

  it("logs out: requires the CSRF header, deletes the session and returns the Cognito logout URL", async () => {
    const cookie = await signIn(ctx);
    expect((await ctx.request("/auth/logout", { method: "POST", cookie })).status).toBe(403);
    const res = await ctx.request("/auth/logout", { method: "POST", cookie, headers: { [CSRF_HEADER]: "1" } });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { redirect: string };
    expect(body.redirect).toContain(`${CONFIG.cognitoDomain}/logout?client_id=client123`);
    expect(ctx.kv.sessions.size).toBe(0);
  });
});

describe("api", () => {
  it("requires a session", async () => {
    const ctx = setup();
    expect((await ctx.request("/api/receipts")).status).toBe(401);
  });

  it("requires the CSRF header on writes", async () => {
    const ctx = setup();
    const cookie = await signIn(ctx);
    const res = await ctx.request("/api/categories", {
      method: "POST",
      cookie,
      body: JSON.stringify({ name: "Pets", color: "#123456" }),
    });
    expect(res.status).toBe(403);
    expect(ctx.repo.createCategory).not.toHaveBeenCalled();
  });

  it("always scopes data access to the session's user", async () => {
    const ctx = setup();
    const cookie = await signIn(ctx, OTHER_USER_ID);
    await ctx.request(`/api/receipts/${RECEIPT_ID}`, { cookie });
    expect(ctx.repo.getReceipt).toHaveBeenCalledWith(OTHER_USER_ID, RECEIPT_ID);
    await ctx.request("/api/receipts?month=2026-11", { cookie });
    expect(ctx.repo.listReceipts).toHaveBeenCalledWith(OTHER_USER_ID, { month: "2026-11", limit: 50 });
  });

  it("returns 404 for another user's receipt (repo finds nothing for this user)", async () => {
    const ctx = setup();
    const cookie = await signIn(ctx);
    const res = await ctx.request(`/api/receipts/${RECEIPT_ID}`, { cookie });
    expect(res.status).toBe(404);
  });

  it("issues an upload ticket with a server-built key and enforces the daily scan limit", async () => {
    const ctx = setup();
    const cookie = await signIn(ctx);
    const upload = () =>
      ctx.request("/api/receipts/uploads", {
        method: "POST",
        cookie,
        headers: { [CSRF_HEADER]: "1", "content-type": "application/json" },
        body: JSON.stringify({ contentType: "image/jpeg", size: 200_000 }),
      });
    const res = await upload();
    expect(res.status).toBe(201);
    const ticket = (await res.json()) as { receiptId: string };
    const key = `receipts/${USER_ID}/${ticket.receiptId}.jpg`;
    expect(ctx.repo.createReceipt).toHaveBeenCalledWith(USER_ID, {
      id: ticket.receiptId,
      imageKey: key,
      contentType: "image/jpeg",
    });
    expect(ctx.storage.createUpload).toHaveBeenCalledWith(key, "image/jpeg", expect.any(Number));
    expect((await upload()).status).toBe(201);
    expect((await upload()).status).toBe(429); // dailyScanLimit = 2
  });

  it("rejects oversized or unsupported uploads", async () => {
    const ctx = setup();
    const cookie = await signIn(ctx);
    const res = await ctx.request("/api/receipts/uploads", {
      method: "POST",
      cookie,
      headers: { [CSRF_HEADER]: "1" },
      body: JSON.stringify({ contentType: "application/pdf", size: 10 }),
    });
    expect(res.status).toBe(400);
  });

  it("rejects assigning a category the user does not own", async () => {
    const ctx = setup();
    ctx.repo.categoryExists.mockResolvedValueOnce(false);
    const cookie = await signIn(ctx);
    const res = await ctx.request(`/api/receipts/${RECEIPT_ID}`, {
      method: "PATCH",
      cookie,
      headers: { [CSRF_HEADER]: "1" },
      body: JSON.stringify({ categoryId: "44444444-4444-4444-8444-444444444444" }),
    });
    expect(res.status).toBe(400);
    expect(ctx.repo.updateReceipt).not.toHaveBeenCalled();
  });

  it("deletes the image when a receipt is deleted", async () => {
    const ctx = setup();
    ctx.repo.deleteReceipt.mockResolvedValueOnce(`receipts/${USER_ID}/${RECEIPT_ID}.jpg`);
    const cookie = await signIn(ctx);
    const res = await ctx.request(`/api/receipts/${RECEIPT_ID}`, {
      method: "DELETE",
      cookie,
      headers: { [CSRF_HEADER]: "1" },
    });
    expect(res.status).toBe(204);
    expect(ctx.storage.delete).toHaveBeenCalledWith(`receipts/${USER_ID}/${RECEIPT_ID}.jpg`);
  });
});
