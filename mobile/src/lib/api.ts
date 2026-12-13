import * as SecureStore from "expo-secure-store";
import type { ApiError } from "../../../shared/types";
import { API_ORIGIN } from "./config";

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const TOKEN_KEY = "coinoisseur.session";
let token: string | null = null;
let onSessionExpired: (() => void) | null = null;

/** Called when the server rejects the stored session, so the app can return to sign-in. */
export const setSessionExpiredHandler = (fn: (() => void) | null) => {
  onSessionExpired = fn;
};

export async function loadToken(): Promise<string | null> {
  token = await SecureStore.getItemAsync(TOKEN_KEY);
  return token;
}

export async function saveToken(value: string): Promise<void> {
  token = value;
  await SecureStore.setItemAsync(TOKEN_KEY, value);
}

export async function clearToken(): Promise<void> {
  token = null;
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export const hasToken = () => token !== null;

/**
 * Calls the API with the session as a bearer token. `x-client: app` asks the sign-in routes for a
 * token in the response (browsers get a cookie); `x-csrf` is required by the API on writes.
 */
export async function api<T>(path: string, init: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
  if (!API_ORIGIN) throw new ApiRequestError(0, "not_configured", "EXPO_PUBLIC_API_ORIGIN is not set in mobile/.env.");
  const bearer = init.token ?? token;
  let res: Response;
  try {
    res = await fetch(`${API_ORIGIN}${path}`, {
      method: init.method ?? "GET",
      headers: {
        "x-client": "app",
        "x-csrf": "1",
        ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
        ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiRequestError(0, "network", "Can't reach the server. Check your connection and try again.");
  }
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => null)) as (T & Partial<ApiError>) | null;
  if (!res.ok) {
    if (res.status === 401 && bearer && bearer === token) onSessionExpired?.();
    throw new ApiRequestError(res.status, data?.error ?? "error", data?.message ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export const fetcher = <T,>(path: string) => api<T>(path);

export const errorMessage = (err: unknown, fallback = "Something went wrong.") =>
  err instanceof Error ? err.message : fallback;
