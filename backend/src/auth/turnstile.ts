/**
 * Cloudflare Turnstile server-side check. A token is single-use, so it must be verified in exactly
 * one place: the Cognito pre sign-up trigger (see linking.ts), which is the one step every email
 * sign-up has to pass through, whether it came from our own page, Cognito's hosted page or a
 * direct call to the Cognito API.
 */

export const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
/** The widget on the sign-up page is rendered with this action; a token from any other widget is refused. */
export const TURNSTILE_SIGNUP_ACTION = "signup";

export type TurnstileResult = { ok: true } | { ok: false; reason: string };

interface SiteverifyResponse {
  success?: boolean;
  action?: string;
  "error-codes"?: string[];
}

export async function verifyTurnstile(
  input: { secret: string; token: string; expectedAction: string },
  fetchFn: typeof fetch = fetch,
): Promise<TurnstileResult> {
  // Cloudflare caps tokens at 2048 characters; anything longer is not a token.
  if (!input.token || input.token.length > 2048) return { ok: false, reason: "missing-or-malformed-token" };
  let res: Response;
  try {
    res = await fetchFn(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret: input.secret, response: input.token }),
      // The pre sign-up trigger has 5 seconds in total.
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    return { ok: false, reason: "siteverify-unreachable" };
  }
  if (!res.ok) return { ok: false, reason: `siteverify-http-${res.status}` };
  const body = (await res.json().catch(() => null)) as SiteverifyResponse | null;
  if (!body?.success) return { ok: false, reason: (body?.["error-codes"] ?? ["rejected"]).join(",") };
  if (body.action !== input.expectedAction) return { ok: false, reason: "wrong-action" };
  return { ok: true };
}
