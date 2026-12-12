export const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
const REQUEST_TIMEOUT_MS = 45_000;

type FetchFn = typeof fetch;

export type ImageMediaType = "image/jpeg" | "image/png" | "image/webp";

/** The parts of the Messages API request this app uses. */
export interface MessagesRequest {
  model: string;
  max_tokens: number;
  temperature: number;
  system: string;
  messages: Array<{
    role: "user";
    content: Array<
      | { type: "text"; text: string }
      | { type: "image"; source: { type: "base64"; media_type: ImageMediaType; data: string } }
    >;
  }>;
  tools: Array<{ name: string; description: string; input_schema: unknown }>;
  tool_choice: { type: "tool"; name: string };
}

/** The parts of the Messages API response this app reads. */
export interface MessagesResponse {
  content?: Array<{ type: string; text?: string; name?: string; input?: unknown }>;
  stop_reason?: string | null;
  usage?: { input_tokens?: number; output_tokens?: number };
}

/** A non-2xx answer from the API. Bad requests and rejected keys will not succeed on retry. */
export class AnthropicApiError extends Error {
  readonly permanent: boolean;
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "AnthropicApiError";
    // 429 (rate limit), 5xx and 529 (overloaded) are worth retrying; the rest are not.
    this.permanent = [400, 401, 403, 404, 413, 422].includes(status);
  }
}

/**
 * Calls Anthropic's Messages API. `getApiKey` is called per request (callers cache it), and the
 * key is only ever sent as a header, never logged or put in an error message.
 */
export function createAnthropicClient(getApiKey: () => Promise<string>, fetchFn: FetchFn = fetch) {
  return async (request: MessagesRequest): Promise<MessagesResponse> => {
    const res = await fetchFn(ANTHROPIC_MESSAGES_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": await getApiKey(),
        "anthropic-version": ANTHROPIC_VERSION,
      },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      let detail = "";
      try {
        const body = (await res.json()) as { error?: { type?: string; message?: string } };
        detail = [body.error?.type, body.error?.message].filter(Boolean).join(": ");
      } catch {
        /* non-JSON error body */
      }
      throw new AnthropicApiError(res.status, `Anthropic API ${res.status}${detail ? ` (${detail})` : ""}`);
    }
    return (await res.json()) as MessagesResponse;
  };
}
