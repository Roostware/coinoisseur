import { describe, expect, it } from "vitest";
import {
  buildConverseRequest,
  extractToolInput,
  matchCategory,
  NotAReceiptError,
  normalizeExtraction,
  TOOL_NAME,
} from "../src/receipts/extraction";

describe("normalizeExtraction", () => {
  it("converts decimal amounts to cents and normalizes fields", () => {
    const result = normalizeExtraction({
      isReceipt: true,
      merchant: "  Corner Market ",
      purchaseDate: "2026-11-30",
      currency: "usd",
      total: 23.45,
      tax: 1.9,
      items: [
        { description: "Apples", quantity: 2, amount: 3.98 },
        { description: "  ", amount: 1 },
      ],
      suggestedCategory: "Groceries",
    });
    expect(result).toEqual({
      merchant: "Corner Market",
      purchaseDate: "2026-11-30",
      currency: "USD",
      totalCents: 2345,
      taxCents: 190,
      items: [{ description: "Apples", quantity: 2, amountCents: 398 }],
      suggestedCategory: "Groceries",
    });
  });

  it("drops invalid dates and currencies instead of failing", () => {
    const result = normalizeExtraction({ isReceipt: true, purchaseDate: "2026-02-31", currency: "dollars" });
    expect(result.purchaseDate).toBeNull();
    expect(result.currency).toBe("USD");
    expect(result.totalCents).toBeNull();
  });

  it("throws NotAReceiptError for non-receipts", () => {
    expect(() => normalizeExtraction({ isReceipt: false })).toThrow(NotAReceiptError);
  });

  it("rejects malformed output", () => {
    expect(() => normalizeExtraction({ isReceipt: true, total: "lots" })).toThrow();
  });
});

describe("Converse request and response", () => {
  it("forces the tool, sets maxTokens and sends the image", () => {
    const req = buildConverseRequest({
      modelId: "us.amazon.nova-2-lite-v1:0",
      image: new Uint8Array([1, 2, 3]),
      contentType: "image/jpeg",
      categoryNames: ["Groceries", "Dining"],
    });
    expect(req.inferenceConfig?.maxTokens).toBeGreaterThan(0);
    expect(req.toolConfig?.toolChoice).toEqual({ tool: { name: TOOL_NAME } });
    expect(req.messages?.[0]?.content?.[0]?.image?.format).toBe("jpeg");
  });

  it("rejects unsupported image types", () => {
    expect(() =>
      buildConverseRequest({ modelId: "m", image: new Uint8Array(), contentType: "image/gif", categoryNames: [] }),
    ).toThrow();
  });

  it("reads the tool input, falling back to JSON text", () => {
    expect(
      extractToolInput({
        output: { message: { role: "assistant", content: [{ toolUse: { toolUseId: "1", name: TOOL_NAME, input: { isReceipt: true } } }] } },
        stopReason: "tool_use",
      } as never),
    ).toEqual({ isReceipt: true });
    expect(
      extractToolInput({
        output: { message: { role: "assistant", content: [{ text: 'Here: {"isReceipt": false}' }] } },
      } as never),
    ).toEqual({ isReceipt: false });
    expect(() => extractToolInput({ output: { message: { role: "assistant", content: [] } } } as never)).toThrow();
  });

  it("matches suggested categories case-insensitively", () => {
    const cats = [{ id: "a", name: "Groceries" }];
    expect(matchCategory("groceries", cats)).toBe("a");
    expect(matchCategory("Fuel", cats)).toBeNull();
    expect(matchCategory(null, cats)).toBeNull();
  });
});
