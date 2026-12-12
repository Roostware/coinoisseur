import type { ContentBlock, ConverseCommandInput, ConverseCommandOutput } from "@aws-sdk/client-bedrock-runtime";

export const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
const REQUEST_TIMEOUT_MS = 45_000;

type FetchFn = typeof fetch;

interface AnthropicBlock {
  type: string;
  text?: string;
  name?: string;
  input?: unknown;
}

interface AnthropicResponse {
  content?: AnthropicBlock[];
  stop_reason?: string | null;
  usage?: { input_tokens?: number; output_tokens?: number };
}

/**
 * Error names match the ones the processor already treats as permanent (a bad request or a
 * rejected key will not succeed on retry) or retryable (rate limits, overload, outages).
 */
export class AnthropicApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name =
      status === 400 || status === 413 || status === 422 || status === 404
        ? "ValidationException"
        : status === 401 || status === 403
          ? "AccessDeniedException"
          : status === 429
            ? "ThrottlingException"
            : "ServiceUnavailableException";
  }
}

/** Maps the Bedrock Converse request the extraction code builds onto the Anthropic Messages API. */
export function toMessagesRequest(input: ConverseCommandInput): Record<string, unknown> {
  const tools = input.toolConfig?.tools ?? [];
  const choice = input.toolConfig?.toolChoice?.tool?.name;
  return {
    model: input.modelId,
    max_tokens: input.inferenceConfig?.maxTokens ?? 2048,
    ...(input.inferenceConfig?.temperature !== undefined ? { temperature: input.inferenceConfig.temperature } : {}),
    system: (input.system ?? []).map((s) => s.text ?? "").join("\n"),
    messages: (input.messages ?? []).map((m) => ({
      role: m.role,
      content: (m.content ?? []).map((block) => {
        if (block.image?.source?.bytes) {
          return {
            type: "image",
            source: {
              type: "base64",
              media_type: `image/${block.image.format}`,
              data: Buffer.from(block.image.source.bytes).toString("base64"),
            },
          };
        }
        return { type: "text", text: block.text ?? "" };
      }),
    })),
    tools: tools.map((t) => ({
      name: t.toolSpec?.name,
      description: t.toolSpec?.description,
      input_schema: t.toolSpec?.inputSchema?.json,
    })),
    ...(choice ? { tool_choice: { type: "tool", name: choice } } : {}),
  };
}

/** Maps the Messages API response back to the shape `extractToolInput` and the usage log expect. */
export function toConverseOutput(res: AnthropicResponse): ConverseCommandOutput {
  return {
    output: {
      message: {
        role: "assistant",
        content: (res.content ?? []).flatMap((b): ContentBlock[] =>
          b.type === "tool_use" && b.name
            ? [{ toolUse: { toolUseId: "", name: b.name, input: b.input as never } }]
            : b.type === "text" && b.text
              ? [{ text: b.text }]
              : [],
        ),
      },
    },
    stopReason: (res.stop_reason ?? "end_turn") as never,
    usage: {
      inputTokens: res.usage?.input_tokens ?? 0,
      outputTokens: res.usage?.output_tokens ?? 0,
      totalTokens: (res.usage?.input_tokens ?? 0) + (res.usage?.output_tokens ?? 0),
    },
    metrics: { latencyMs: 0 },
    $metadata: {},
  };
}

/**
 * A drop-in replacement for Bedrock's Converse call that talks to Anthropic's API directly.
 * `getApiKey` is called per request (callers cache it), and the key is only ever sent as a header.
 */
export function createAnthropicConverse(getApiKey: () => Promise<string>, fetchFn: FetchFn = fetch) {
  return async (input: ConverseCommandInput): Promise<ConverseCommandOutput> => {
    const res = await fetchFn(ANTHROPIC_MESSAGES_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": await getApiKey(),
        "anthropic-version": ANTHROPIC_VERSION,
      },
      body: JSON.stringify(toMessagesRequest(input)),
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
    return toConverseOutput((await res.json()) as AnthropicResponse);
  };
}
