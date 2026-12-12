import { describe, expect, it } from "vitest";
import {
  buildMessagesRequest,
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

describe("Messages request and response", () => {
  const build = () =>
    buildMessagesRequest({
      modelId: "claude-haiku-5-5",
      image: new Uint8Array([1, 2, 3]),
      contentType: "image/png",
      categoryNames: ["Groceries", "Dining"],
    });

  it("forces the tool, sets max_tokens and sends the image as base64", () => {
    const req = build();
    expect(req.model).toBe("claude-haiku-5-5");
    expect(req.max_tokens).toBeGreaterThan(0);
    // Newer models reject `temperature` outright (HTTP 400), so it must not be sent.
    expect(req).not.toHaveProperty("temperature");
    expect(req.system).toContain("record_receipt");
    expect(req.tool_choice).toEqual({ type: "tool", name: TOOL_NAME });
    expect(req.tools[0]?.name).toBe(TOOL_NAME);
    expect((req.tools[0]?.input_schema as { required: string[] }).required).toEqual(["isReceipt"]);
    const [image, text] = req.messages[0]!.content;
    expect(image).toEqual({ type: "image", source: { type: "base64", media_type: "image/png", data: "AQID" } });
    expect(text).toMatchObject({ type: "text" });
    expect(JSON.stringify(text)).toContain("Groceries, Dining");
  });

  it("rejects unsupported image types", () => {
    expect(() =>
      buildMessagesRequest({ modelId: "m", image: new Uint8Array(), contentType: "image/gif", categoryNames: [] }),
    ).toThrow();
  });

  it("reads the tool input, falling back to JSON text", () => {
    expect(
      extractToolInput({ content: [{ type: "tool_use", name: TOOL_NAME, input: { isReceipt: true } }], stop_reason: "tool_use" }),
    ).toEqual({ isReceipt: true });
    expect(extractToolInput({ content: [{ type: "text", text: 'Here: {"isReceipt": false}' }] })).toEqual({ isReceipt: false });
    expect(() => extractToolInput({ content: [], stop_reason: "max_tokens" })).toThrow(/max_tokens/);
  });

  it("matches suggested categories case-insensitively", () => {
    const cats = [{ id: "a", name: "Groceries" }];
    expect(matchCategory("groceries", cats)).toBe("a");
    expect(matchCategory("Fuel", cats)).toBeNull();
    expect(matchCategory(null, cats)).toBeNull();
  });
});
