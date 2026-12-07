import { randomUUID } from "node:crypto";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { z, ZodError } from "zod";
import {
  ALLOWED_UPLOAD_TYPES,
  IDENTITY_PROVIDERS,
  MAX_UPLOAD_BYTES,
  type ApiError,
  type Receipt,
  type UploadTicket,
  type User,
} from "../../shared/types";
import type { AuthClient, TokenSet, VerifiedIdentity } from "./auth/cognito";
import { registerPasswordRoutes } from "./auth/password-routes";
import type { RuntimeConfig } from "./config";
import type { Repo } from "./data/repo";
import { clearCookie, OAUTH_STATE_COOKIE, parseCookies, serializeCookie, SESSION_COOKIE } from "./lib/cookies";
import { pkceChallenge, randomToken, safeEqual, sha256Base64Url } from "./lib/crypto";
import type { KvStore } from "./lib/kv";
import type { ReceiptStorage } from "./lib/storage";
import { isUuid, receiptImageKey } from "./receipts/keys";

export const SESSION_TTL_SECONDS = 7 * 24 * 3600;
const OAUTH_STATE_TTL_SECONDS = 600;
export const CSRF_HEADER = "x-csrf";
export const ORIGIN_VERIFY_HEADER = "x-origin-verify";

export type AppRepo = Pick<
  Repo,
  | "upsertUser"
  | "listCategories"
  | "createCategory"
  | "updateCategory"
  | "deleteCategory"
  | "categoryExists"
  | "createReceipt"
  | "listReceipts"
  | "getReceipt"
  | "updateReceipt"
  | "deleteReceipt"
  | "monthSummary"
>;

export interface AppDeps {
  kv: KvStore;
  repo: AppRepo;
  storage: ReceiptStorage;
  auth: AuthClient;
  config: () => Promise<RuntimeConfig>;
  /** Shared secret CloudFront adds to every origin request; blocks direct calls to API Gateway. */
  originVerify: string;
  dailyScanLimit: number;
  log?: (msg: string, data?: Record<string, unknown>) => void;
}

export type Env = { Variables: { user: User } };

const nowSeconds = () => Math.floor(Date.now() / 1000);
const today = () => new Date().toISOString().slice(0, 10);

function apiError(c: Context, status: 400 | 401 | 403 | 404 | 429 | 500 | 502, error: string, message: string) {
  return c.json<ApiError>({ error, message }, status);
}

// ---- request validation ----

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const cents = z.number().int().min(-100_000_000).max(1_000_000_000);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const categoryCreate = z.object({
  name: z.string().trim().min(1).max(60),
  color: hexColor,
  monthlyLimitCents: cents.min(0).nullable().optional(),
});
const categoryUpdate = categoryCreate.partial();

const uploadRequest = z.object({
  contentType: z.enum(ALLOWED_UPLOAD_TYPES),
  size: z.number().int().min(1).max(MAX_UPLOAD_BYTES),
});

const receiptUpdate = z.object({
  merchant: z.string().trim().max(200).nullable().optional(),
  purchaseDate: isoDate.nullable().optional(),
  totalCents: cents.nullable().optional(),
  taxCents: cents.nullable().optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  items: z
    .array(
      z.object({
        description: z.string().trim().min(1).max(300),
        quantity: z.number().finite().nullable(),
        amountCents: cents,
      }),
    )
    .max(200)
    .optional(),
});

export function createApp(deps: AppDeps) {
  const log = deps.log ?? (() => undefined);
  const app = new Hono<Env>();

  app.onError((err, c) => {
    if (err instanceof ZodError) return apiError(c, 400, "invalid_request", err.issues[0]?.message ?? "Invalid request");
    log("Unhandled error", { error: String(err), path: c.req.path });
    return apiError(c, 500, "internal_error", "Something went wrong.");
  });
  app.notFound((c) => apiError(c, 404, "not_found", "Not found."));

  // Every request must come through CloudFront (which adds this header).
  app.use("*", async (c, next) => {
    const header = c.req.header(ORIGIN_VERIFY_HEADER) ?? "";
    if (!safeEqual(header, deps.originVerify)) return apiError(c, 403, "forbidden", "Forbidden.");
    c.header("cache-control", "no-store");
    await next();
  });

  const csrf: MiddlewareHandler<Env> = async (c, next) => {
    // Browsers only send custom headers cross-site after a CORS preflight, which this API never
    // approves, so requiring one blocks cross-site request forgery for cookie-authenticated calls.
    if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method) && c.req.header(CSRF_HEADER) !== "1") {
      return apiError(c, 403, "csrf", "Missing CSRF header.");
    }
    await next();
  };

  const requireSession: MiddlewareHandler<Env> = async (c, next) => {
    const token = parseCookies(c.req.header("cookie"))[SESSION_COOKIE];
    if (!token) return apiError(c, 401, "unauthenticated", "Please sign in.");
    const session = await deps.kv.getSession(sha256Base64Url(token));
    if (!session) {
      c.header("set-cookie", clearCookie(SESSION_COOKIE));
      return apiError(c, 401, "unauthenticated", "Your session has expired. Please sign in again.");
    }
    c.set("user", { id: session.userId, email: session.email, name: session.name });
    await next();
  };

  /** Records the user and starts a server-side session; the browser gets only an opaque HttpOnly cookie. */
  const startSession = async (c: Context<Env>, identity: VerifiedIdentity) => {
    await deps.repo.upsertUser({ id: identity.sub, email: identity.email, name: identity.name });
    const token = randomToken();
    const created = nowSeconds();
    await deps.kv.putSession(sha256Base64Url(token), {
      userId: identity.sub,
      email: identity.email,
      name: identity.name,
      createdAt: created,
      expiresAt: created + SESSION_TTL_SECONDS,
    });
    c.header("set-cookie", serializeCookie(SESSION_COOKIE, token, { maxAgeSeconds: SESSION_TTL_SECONDS }), {
      append: true,
    });
  };

  /** Password sign-in: verify the ID token Cognito issued, then start a session. */
  const finishSignIn = async (c: Context<Env>, tokens: TokenSet) => {
    const identity = await deps.auth.verifyIdToken(tokens.idToken);
    // The app uses its own session from here on; Cognito's refresh token is not needed.
    if (tokens.refreshToken) await deps.auth.revokeRefreshToken(tokens.refreshToken).catch(() => undefined);
    await startSession(c, identity);
  };

  // ---------------- /auth ----------------

  registerPasswordRoutes({ app, deps, csrf, finishSignIn, log });

  app.get("/auth/login", async (c) => {
    const cfg = await deps.config();
    const provider = c.req.query("provider");
    if (provider && !(IDENTITY_PROVIDERS as readonly string[]).includes(provider)) {
      return apiError(c, 400, "invalid_provider", "Unknown sign-in provider.");
    }
    const returnOrigin = c.req.query("local") === "1" && cfg.localDevOrigin ? cfg.localDevOrigin : cfg.appOrigin;
    const state = randomToken();
    const codeVerifier = randomToken(48);
    const nonce = randomToken();
    const redirectUri = `${returnOrigin}/auth/callback`;
    await deps.kv.putOAuthState(state, {
      codeVerifier,
      nonce,
      redirectUri,
      returnOrigin,
      ...(provider ? { provider } : {}),
      ...(c.req.query("retry") === "1" ? { retried: true } : {}),
      expiresAt: nowSeconds() + OAUTH_STATE_TTL_SECONDS,
    });

    const params = new URLSearchParams({
      response_type: "code",
      client_id: cfg.clientId,
      redirect_uri: redirectUri,
      scope: "openid email profile",
      state,
      nonce,
      code_challenge: pkceChallenge(codeVerifier),
      code_challenge_method: "S256",
    });
    if (provider) params.set("identity_provider", provider);
    else if (c.req.query("screen") === "signup") params.set("screen_hint", "signup");

    c.header("set-cookie", serializeCookie(OAUTH_STATE_COOKIE, state, { maxAgeSeconds: OAUTH_STATE_TTL_SECONDS }));
    return c.redirect(`${cfg.cognitoDomain}/oauth2/authorize?${params.toString()}`, 302);
  });

  app.get("/auth/callback", async (c) => {
    const cfg = await deps.config();
    const fail = (reason: string) => {
      c.header("set-cookie", clearCookie(OAUTH_STATE_COOKIE), { append: true });
      return c.redirect(`/?authError=${encodeURIComponent(reason)}`, 302);
    };
    const code = c.req.query("code");
    const state = c.req.query("state");
    const cookieState = parseCookies(c.req.header("cookie"))[OAUTH_STATE_COOKIE];
    const stateMatches = !!state && !!cookieState && safeEqual(state, cookieState);

    // Diagnostics only: parameter names and Cognito's error text, never codes, state values or tokens.
    log("Auth callback", {
      params: Object.keys(c.req.query()),
      hasCookie: !!cookieState,
      stateMatches,
      error: c.req.query("error"),
      errorDescription: (c.req.query("error_description") ?? "").slice(0, 200) || undefined,
    });

    const error = c.req.query("error");
    if (error) {
      // After the pre sign-up trigger links a new social identity to an existing account,
      // Cognito can fail that first attempt with "Already found an entry for username ...".
      // Signing in again succeeds, so retry once automatically with the same provider.
      const pending = stateMatches ? await deps.kv.takeOAuthState(state!) : null;
      const linked = /already found an entry for username/i.test(c.req.query("error_description") ?? "");
      if (linked && pending?.provider && !pending.retried) {
        const params = new URLSearchParams({ provider: pending.provider, retry: "1" });
        if (pending.returnOrigin === cfg.localDevOrigin) params.set("local", "1");
        c.header("set-cookie", clearCookie(OAUTH_STATE_COOKIE));
        return c.redirect(`/auth/login?${params.toString()}`, 302);
      }
      return fail(error);
    }

    if (!code || !stateMatches) return fail("invalid_state");
    const pending = await deps.kv.takeOAuthState(state!);
    if (!pending) return fail("expired");

    let identity;
    try {
      const tokens = await deps.auth.exchangeCode({
        code,
        redirectUri: pending.redirectUri,
        codeVerifier: pending.codeVerifier,
      });
      identity = await deps.auth.verifyIdToken(tokens.idToken, pending.nonce);
      // The app uses its own session from here on; Cognito's refresh token is not needed.
      if (tokens.refreshToken) {
        await deps.auth.revokeRefreshToken(tokens.refreshToken).catch(() => undefined);
      }
    } catch (err) {
      log("Sign-in failed", { error: String(err) });
      return fail("signin_failed");
    }

    await startSession(c, identity);
    c.header("set-cookie", clearCookie(OAUTH_STATE_COOKIE), { append: true });
    const returnOrigin = [cfg.appOrigin, cfg.localDevOrigin].includes(pending.returnOrigin)
      ? pending.returnOrigin
      : cfg.appOrigin;
    return c.redirect(`${returnOrigin}/dashboard/`, 302);
  });

  app.get("/auth/me", requireSession, (c) => c.json({ user: c.get("user") }));

  app.post("/auth/logout", csrf, async (c) => {
    const cfg = await deps.config();
    const token = parseCookies(c.req.header("cookie"))[SESSION_COOKIE];
    if (token) await deps.kv.deleteSession(sha256Base64Url(token));
    c.header("set-cookie", clearCookie(SESSION_COOKIE));
    const origin = c.req.header("origin");
    const returnOrigin = origin && origin === cfg.localDevOrigin ? origin : cfg.appOrigin;
    // Also end the Cognito managed-login session so the next sign-in asks for credentials.
    const params = new URLSearchParams({ client_id: cfg.clientId, logout_uri: `${returnOrigin}/` });
    return c.json({ redirect: `${cfg.cognitoDomain}/logout?${params.toString()}` });
  });

  // ---------------- /api ----------------

  const api = new Hono<Env>();
  api.use("*", csrf, requireSession);

  api.get("/categories", async (c) => c.json({ categories: await deps.repo.listCategories(c.get("user").id) }));

  api.post("/categories", async (c) => {
    const body = categoryCreate.parse(await c.req.json());
    const category = await deps.repo.createCategory(c.get("user").id, {
      name: body.name,
      color: body.color,
      monthlyLimitCents: body.monthlyLimitCents ?? null,
    });
    return c.json({ category }, 201);
  });

  api.patch("/categories/:id", async (c) => {
    const id = c.req.param("id");
    if (!isUuid(id)) return apiError(c, 404, "not_found", "Category not found.");
    const category = await deps.repo.updateCategory(c.get("user").id, id, categoryUpdate.parse(await c.req.json()));
    return category ? c.json({ category }) : apiError(c, 404, "not_found", "Category not found.");
  });

  api.delete("/categories/:id", async (c) => {
    const id = c.req.param("id");
    if (!isUuid(id) || !(await deps.repo.deleteCategory(c.get("user").id, id))) {
      return apiError(c, 404, "not_found", "Category not found.");
    }
    return c.body(null, 204);
  });

  api.get("/receipts", async (c) => {
    const m = c.req.query("month");
    const limit = Math.min(Math.max(Number(c.req.query("limit") ?? "50") || 50, 1), 200);
    const receipts = await deps.repo.listReceipts(c.get("user").id, {
      month: m ? month.parse(m) : undefined,
      limit,
    });
    return c.json({ receipts });
  });

  api.post("/receipts/uploads", async (c) => {
    const user = c.get("user");
    const body = uploadRequest.parse(await c.req.json());
    if (!(await deps.kv.tryConsumeScan(user.id, today(), deps.dailyScanLimit))) {
      return apiError(c, 429, "scan_limit", `You can scan up to ${deps.dailyScanLimit} receipts per day.`);
    }
    const receiptId = randomUUID();
    const key = receiptImageKey(user.id, receiptId, body.contentType);
    await deps.repo.createReceipt(user.id, { id: receiptId, imageKey: key, contentType: body.contentType });
    const upload = await deps.storage.createUpload(key, body.contentType, MAX_UPLOAD_BYTES);
    return c.json<UploadTicket>({ receiptId, url: upload.url, fields: upload.fields, maxBytes: MAX_UPLOAD_BYTES }, 201);
  });

  api.get("/receipts/:id", async (c) => {
    const id = c.req.param("id");
    const found = isUuid(id) ? await deps.repo.getReceipt(c.get("user").id, id) : null;
    if (!found) return apiError(c, 404, "not_found", "Receipt not found.");
    const { imageKey, ...rest } = found;
    const receipt: Receipt = { ...rest, imageUrl: await deps.storage.viewUrl(imageKey) };
    return c.json({ receipt });
  });

  api.patch("/receipts/:id", async (c) => {
    const user = c.get("user");
    const id = c.req.param("id");
    if (!isUuid(id)) return apiError(c, 404, "not_found", "Receipt not found.");
    const update = receiptUpdate.parse(await c.req.json());
    if (update.categoryId && !(await deps.repo.categoryExists(user.id, update.categoryId))) {
      return apiError(c, 400, "invalid_category", "Unknown category.");
    }
    if (!(await deps.repo.updateReceipt(user.id, id, update))) {
      return apiError(c, 404, "not_found", "Receipt not found.");
    }
    return c.body(null, 204);
  });

  api.delete("/receipts/:id", async (c) => {
    const id = c.req.param("id");
    const key = isUuid(id) ? await deps.repo.deleteReceipt(c.get("user").id, id) : null;
    if (!key) return apiError(c, 404, "not_found", "Receipt not found.");
    await deps.storage.delete(key);
    return c.body(null, 204);
  });

  api.get("/summary", async (c) => {
    const m = month.parse(c.req.query("month") ?? new Date().toISOString().slice(0, 7));
    return c.json({ summary: await deps.repo.monthSummary(c.get("user").id, m) });
  });

  app.route("/api", api);
  return app;
}
