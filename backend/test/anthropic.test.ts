import { describe, expect, it, vi } from "vitest";
import { createAnthropicConverse, toMessagesRequest } from "../src/receipts/anthropic";
import { buildConverseRequest, extractToolInput, normalizeExtraction, TOOL_NAME } from "../src/receipts/extraction";

const request = () =>
  buildConverseRequest({
    modelId: "claude-haiku-5-5",
    image: new Uint8Array([1, 2, 3]),
    contentType: "image/png",
    categoryNames: ["Groceries", "Dining"],
  });

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe("toMessagesRequest", () => {
  it("maps the receipt request onto the Messages API and forces the tool", () => {
    const body = toMessagesRequest(request()) as {
      model: string;
      max_tokens: number;
      temperature: number;
      system: string;
      messages: Array<{ role: string; content: Array<Record<string, unknown>> }>;
      tools: Array<{ name: string; input_schema: { required: string[] } }>;
      tool_choice: unknown;
    };
    expect(body.model).toBe("claude-haiku-5-5");
    expect(body.max_tokens).toBeGreaterThan(0);
    expect(body.temperature).toBe(0);
    expect(body.system).toContain("record_receipt");
    expect(body.tool_choice).toEqual({ type: "tool", name: TOOL_NAME });
    expect(body.tools[0]?.name).toBe(TOOL_NAME);
    expect(body.tools[0]?.input_schema.required).toEqual(["isReceipt"]);
    const [image, text] = body.messages[0]!.content;
    expect(image).toEqual({ type: "image", source: { type: "base64", media_type: "image/png", data: "AQID" } });
    expect(text?.type).toBe("text");
    expect(String(text?.text)).toContain("Groceries, Dining");
  });
});

describe("createAnthropicConverse", () => {
  const apiKey = "sk-ant-test-key";

  it("returns a response the existing extraction code can read, and sends the key only as a header", async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      json(200, {
        content: [
          { type: "tool_use", id: "t1", name: TOOL_NAME, input: { isReceipt: true, merchant: "Corner Market", total: 4.5 } },
        ],
        stop_reason: "tool_use",
        usage: { input_tokens: 1200, output_tokens: 80 },
      }),
    );
    const converse = createAnthropicConverse(async () => apiKey, fetchFn);
    const out = await converse(request());

    expect(normalizeExtraction(extractToolInput(out)).totalCents).toBe(450);
    expect(out.usage).toMatchObject({ inputTokens: 1200, outputTokens: 80 });

    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe(apiKey);
    expect(String(init.body)).not.toContain(apiKey);
  });

  it.each([
    [400, "ValidationException"],
    [401, "AccessDeniedException"],
    [403, "AccessDeniedException"],
    [429, "ThrottlingException"],
    [500, "ServiceUnavailableException"],
    [529, "ServiceUnavailableException"],
  ])("maps HTTP %i to %s so the processor retries or gives up correctly", async (status, name) => {
    const fetchFn = vi.fn().mockResolvedValue(json(status, { error: { type: "x_error", message: "nope" } }));
    const converse = createAnthropicConverse(async () => apiKey, fetchFn);
    const err = await converse(request()).catch((e: unknown) => e as Error);
    expect((err as Error).name).toBe(name);
    expect((err as Error).message).toContain(String(status));
    expect((err as Error).message).not.toContain(apiKey);
  });

  it("leaves a response with no tool call for extractToolInput to reject", async () => {
    const fetchFn = vi.fn().mockResolvedValue(json(200, { content: [], stop_reason: "max_tokens" }));
    const converse = createAnthropicConverse(async () => apiKey, fetchFn);
    const out = await converse(request());
    expect(out.stopReason).toBe("max_tokens");
    expect(() => extractToolInput(out)).toThrow(/max_tokens/);
  });
});
