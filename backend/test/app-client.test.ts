import { describe, expect, it } from "vitest";
import { APP_REDIRECT, createApp, CLIENT_HEADER, CSRF_HEADER, ORIGIN_VERIFY_HEADER } from "../src/app";
import { OAUTH_STATE_COOKIE, SESSION_COOKIE } from "../src/lib/cookies";
import { pkceChallenge, sha256Base64Url } from "../src/lib/crypto";
import { makeDeps, ORIGIN_VERIFY, USER_ID } from "./fakes";

const verifier = "v".repeat(60);
const challenge = pkceChallenge(verifier);

function setup() {
  const ctx = makeDeps();
  const app = createApp(ctx.deps);
  const base = { [ORIGIN_VERIFY_HEADER]: ORIGIN_VERIFY };
  const get = (path: string, headers: Record<string, string> = {}) => app.request(path, { headers: { ...base, ...headers } });
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    app.request(path, {
      method: "POST",
      headers: { ...base, [CSRF_HEADER]: "1", "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  return { ...ctx, get, post };
}

async function browserSignIn(ctx: ReturnType<typeof setup>, query = `app_challenge=${challenge}`) {
  const login = await ctx.get(`/auth/login?${query}`);
  const state = new URL(login.headers.get("location")!).searchParams.get("state")!;
  const cb = await ctx.get(`/auth/callback?code=abc&state=${state}`, { cookie: `${OAUTH_STATE_COOKIE}=${state}` });
  return { login, state, cb };
}

describe("Android app: password sign-in", () => {
  it("returns the session token instead of setting a cookie", async () => {
    const ctx = setup();
    const res = await ctx.post("/auth/signin", { email: "a@example.com", password: "pw" }, { [CLIENT_HEADER]: "app" });
    const { status, token } = (await res.json()) as { status: string; token: string };
    expect(status).toBe("signed_in");
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(ctx.kv.sessions.has(sha256Base64Url(token))).toBe(true);

    const me = await ctx.get("/auth/me", { authorization: `Bearer ${token}` });
    expect(((await me.json()) as { user: { id: string } }).user.id).toBe(USER_ID);
    expect((await ctx.get("/api/categories", { authorization: `Bearer ${token}` })).status).toBe(200);
  });

  it("returns the token after MFA too", async () => {
    const ctx = setup();
    ctx.auth.passwordSignIn.mockResolvedValueOnce({ kind: "mfa", session: "s", username: "u" });
    const first = await ctx.post("/auth/signin", { email: "a@example.com", password: "pw" }, { [CLIENT_HEADER]: "app" });
    const { challengeId } = (await first.json()) as { challengeId: string };
    const second = await ctx.post("/auth/signin/mfa", { challengeId, code: "123456" }, { [CLIENT_HEADER]: "app" });
    expect(typeof ((await second.json()) as { token: string }).token).toBe("string");
  });

  it("keeps browsers on cookies and never leaks the token into their response", async () => {
    const ctx = setup();
    const res = await ctx.post("/auth/signin", { email: "a@example.com", password: "pw" });
    expect(await res.json()).toEqual({ status: "signed_in" });
    expect(res.headers.getSetCookie().some((c) => c.startsWith(`${SESSION_COOKIE}=`))).toBe(true);
  });

  it("rejects an unknown bearer token and signs out by bearer token", async () => {
    const ctx = setup();
    expect((await ctx.get("/auth/me", { authorization: "Bearer nope" })).status).toBe(401);
    const signin = await ctx.post("/auth/signin", { email: "a@example.com", password: "pw" }, { [CLIENT_HEADER]: "app" });
    const { token } = (await signin.json()) as { token: string };
    expect((await ctx.post("/auth/logout", {}, { authorization: `Bearer ${token}` })).status).toBe(200);
    expect((await ctx.get("/auth/me", { authorization: `Bearer ${token}` })).status).toBe(401);
  });
});

describe("Android app: browser (Google) sign-in", () => {
  it("rejects a malformed app challenge", async () => {
    expect((await setup().get("/auth/login?app_challenge=short")).status).toBe(400);
  });

  it("returns to the app with a one-time code (no cookie) that exchanges for a token", async () => {
    const ctx = setup();
    const { cb } = await browserSignIn(ctx);
    const location = new URL(cb.headers.get("location")!);
    expect(`${location.protocol}//${location.host}`).toBe(APP_REDIRECT);
    expect(cb.headers.getSetCookie().some((c) => c.startsWith(`${SESSION_COOKIE}=`) && !c.includes("Max-Age=0"))).toBe(false);
    const code = location.searchParams.get("code")!;

    const res = await ctx.post("/auth/app/token", { code, codeVerifier: verifier });
    expect(res.status).toBe(200);
    const { token } = (await res.json()) as { token: string };
    expect((await ctx.get("/auth/me", { authorization: `Bearer ${token}` })).status).toBe(200);
    // Single use.
    expect((await ctx.post("/auth/app/token", { code, codeVerifier: verifier })).status).toBe(400);
  });

  it("refuses the code without the matching PKCE verifier, and a wrong guess burns it", async () => {
    const ctx = setup();
    const { cb } = await browserSignIn(ctx);
    const code = new URL(cb.headers.get("location")!).searchParams.get("code")!;
    expect((await ctx.post("/auth/app/token", { code, codeVerifier: "x".repeat(60) })).status).toBe(400);
    expect((await ctx.post("/auth/app/token", { code, codeVerifier: verifier })).status).toBe(400);
  });

  it("reports failures to the app, not the website", async () => {
    const ctx = setup();
    ctx.auth.verifyIdToken.mockRejectedValueOnce(new Error("bad nonce"));
    const { cb } = await browserSignIn(ctx);
    expect(cb.headers.get("location")).toBe(`${APP_REDIRECT}?error=signin_failed`);
  });

  it("keeps the app challenge through the account-linking retry", async () => {
    const ctx = setup();
    const login = await ctx.get(`/auth/login?provider=Google&app_challenge=${challenge}`);
    const state = new URL(login.headers.get("location")!).searchParams.get("state")!;
    const desc = encodeURIComponent("Already found an entry for username G_1");
    const res = await ctx.get(`/auth/callback?error=invalid_request&error_description=${desc}&state=${state}`, {
      cookie: `${OAUTH_STATE_COOKIE}=${state}`,
    });
    expect(res.headers.get("location")).toBe(`/auth/login?provider=Google&retry=1&app_challenge=${challenge}`);
  });
});

describe("Android app: sign-up", () => {
  const body = { email: "Ada@Example.com ", password: "Correct-horse-9", name: "Ada" };

  it("signs up without a Turnstile token, even when Turnstile is not set up", async () => {
    const ctx = setup();
    const res = await ctx.post("/auth/signup", body, { [CLIENT_HEADER]: "app" });
    expect(res.status).toBe(200);
    expect(ctx.auth.signUp).toHaveBeenCalledWith({ email: "ada@example.com", password: "Correct-horse-9", name: "Ada", app: true });
  });

  it("never forwards a Turnstile token for the app, and still validates the email", async () => {
    const ctx = setup();
    await ctx.post("/auth/signup", { ...body, turnstileToken: "ignored" }, { [CLIENT_HEADER]: "app" });
    expect(ctx.auth.signUp.mock.calls[0]![0]).not.toHaveProperty("turnstileToken");
    expect((await ctx.post("/auth/signup", { ...body, email: "nope" }, { [CLIENT_HEADER]: "app" })).status).toBe(400);
  });

  it("still requires the token from browsers", async () => {
    const ctx = setup();
    expect((await ctx.post("/auth/signup", body)).status).toBe(400);
    expect(ctx.auth.signUp).not.toHaveBeenCalled();
  });
});
