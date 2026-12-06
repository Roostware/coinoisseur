import type { ApiError } from "../../shared/types";

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Calls the same-origin API. The session cookie is sent automatically (HttpOnly, so
 * JavaScript never sees it); the x-csrf header proves the request came from this app.
 */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: init.method ?? "GET",
    credentials: "same-origin",
    headers: {
      "x-csrf": "1",
      ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => null)) as (T & Partial<ApiError>) | null;
  if (!res.ok) {
    throw new ApiRequestError(res.status, data?.error ?? "error", data?.message ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export const fetcher = <T,>(path: string) => api<T>(path);

/** Login URL for a provider (or the email/password page). In `next dev`, returns to localhost. */
export function loginUrl(provider?: string, screen?: "signup"): string {
  const params = new URLSearchParams();
  if (provider) params.set("provider", provider);
  if (screen) params.set("screen", screen);
  if (process.env.NODE_ENV === "development") params.set("local", "1");
  const qs = params.toString();
  return `/auth/login${qs ? `?${qs}` : ""}`;
}

export async function logout(): Promise<void> {
  const { redirect } = await api<{ redirect: string }>("/auth/logout", { method: "POST" });
  window.location.assign(redirect);
}
