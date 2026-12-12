import { describe, expect, it, vi } from "vitest";
import { AnthropicApiError, createAnthropicClient } from "../src/receipts/anthropic";
import { buildMessagesRequest, extractToolInput, normalizeExtraction, TOOL_NAME } from "../src/receipts/extraction";

const request = () =>
  buildMessagesRequest({
    modelId: "claude-haiku-5-5",
    image: new Uint8Array([1, 2, 3]),
    contentType: "image/png",
    categoryNames: ["Groceries", "Dining"],
  });

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const apiKey = "sk-ant-test-key";

describe("createAnthropicClient", () => {
  it("posts the request and returns a response the extraction code can read", async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      json(200, {
        content: [
          { type: "tool_use", id: "t1", name: TOOL_NAME, input: { isReceipt: true, merchant: "Corner Market", total: 4.5 } },
        ],
        stop_reason: "tool_use",
        usage: { input_tokens: 1200, output_tokens: 80 },
      }),
    );
    const send = createAnthropicClient(async () => apiKey, fetchFn);
    const out = await send(request());

    expect(normalizeExtraction(extractToolInput(out)).totalCents).toBe(450);
    expect(out.usage).toEqual({ input_tokens: 1200, output_tokens: 80 });

    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(JSON.parse(String(init.body))).toMatchObject({ model: "claude-haiku-5-5", tool_choice: { type: "tool" } });
    const headers = init.headers as Record<string, string>;
    expect(headers["x-api-key"]).toBe(apiKey);
    expect(headers["anthropic-version"]).toBeTruthy();
    // The key only ever travels as a header.
    expect(String(init.body)).not.toContain(apiKey);
  });

  it.each([
    [400, true],
    [401, true],
    [403, true],
    [404, true],
    [413, true],
    [429, false],
    [500, false],
    [529, false],
  ])("treats HTTP %i as permanent=%s so the processor retries or gives up correctly", async (status, permanent) => {
    const fetchFn = vi.fn().mockResolvedValue(json(status, { error: { type: "x_error", message: "nope" } }));
    const send = createAnthropicClient(async () => apiKey, fetchFn);
    const err = await send(request()).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AnthropicApiError);
    expect((err as AnthropicApiError).permanent).toBe(permanent);
    expect((err as Error).message).toContain(`${status}`);
    expect((err as Error).message).toContain("x_error: nope");
    expect((err as Error).message).not.toContain(apiKey);
  });

  it("copes with a non-JSON error body", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response("<html>bad gateway</html>", { status: 502 }));
    const send = createAnthropicClient(async () => apiKey, fetchFn);
    await expect(send(request())).rejects.toThrow("Anthropic API 502");
  });

  it("leaves a response with no tool call for extractToolInput to reject", async () => {
    const fetchFn = vi.fn().mockResolvedValue(json(200, { content: [], stop_reason: "max_tokens" }));
    const send = createAnthropicClient(async () => apiKey, fetchFn);
    const out = await send(request());
    expect(() => extractToolInput(out)).toThrow(/max_tokens/);
  });
});
