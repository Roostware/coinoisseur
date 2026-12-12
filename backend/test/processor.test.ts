import type { SQSRecord } from "aws-lambda";
import { describe, expect, it, vi } from "vitest";
import { AnthropicApiError } from "../src/receipts/anthropic";
import { TOOL_NAME } from "../src/receipts/extraction";
import { handleSqsEvent, objectKeysFromSqsRecord, processReceiptKey, type ProcessorDeps } from "../src/receipts/processor";

const USER = "11111111-1111-4111-8111-111111111111";
const RECEIPT = "33333333-3333-4333-8333-333333333333";
const KEY = `receipts/${USER}/${RECEIPT}.jpg`;

function toolResponse(input: unknown) {
  return {
    content: [{ type: "tool_use", id: "t", name: TOOL_NAME, input }],
    stop_reason: "tool_use",
    usage: { input_tokens: 10, output_tokens: 5 },
  };
}

function deps(overrides: Partial<ProcessorDeps> = {}) {
  const repo = {
    claimForProcessing: vi.fn().mockResolvedValue(true),
    listCategories: vi.fn().mockResolvedValue([{ id: "cat-g", name: "Groceries", color: "#000", monthlyLimitCents: null }]),
    saveExtraction: vi.fn().mockResolvedValue(undefined),
    markFailed: vi.fn().mockResolvedValue(undefined),
  };
  const d: ProcessorDeps = {
    repo,
    storage: { read: vi.fn().mockResolvedValue({ bytes: new Uint8Array([1]), contentType: "image/jpeg" }) },
    send: vi.fn().mockResolvedValue(
      toolResponse({ isReceipt: true, merchant: "Shop", total: 10, suggestedCategory: "groceries" }),
    ),
    modelId: "model",
    maxAttempts: 3,
    ...overrides,
  };
  return { d, repo };
}

function sqsRecord(body: unknown, receiveCount = 1): SQSRecord {
  return {
    messageId: "m1",
    body: JSON.stringify(body),
    attributes: { ApproximateReceiveCount: String(receiveCount) },
  } as unknown as SQSRecord;
}

describe("processReceiptKey", () => {
  it("extracts, matches the category and saves", async () => {
    const { d, repo } = deps();
    await processReceiptKey(d, KEY, 1);
    expect(repo.saveExtraction).toHaveBeenCalledWith(
      USER,
      RECEIPT,
      expect.objectContaining({ merchant: "Shop", totalCents: 1000 }),
      "cat-g",
      expect.any(String),
    );
  });

  it("skips receipts that were deleted or already processed", async () => {
    const { d, repo } = deps();
    repo.claimForProcessing.mockResolvedValueOnce(false);
    await processReceiptKey(d, KEY, 1);
    expect(d.send).not.toHaveBeenCalled();
  });

  it("ignores keys outside the receipts layout", async () => {
    const { d, repo } = deps();
    await processReceiptKey(d, "receipts/../../etc/passwd", 1);
    expect(repo.claimForProcessing).not.toHaveBeenCalled();
  });

  it("marks non-receipts as failed without retrying", async () => {
    const { d, repo } = deps({ send: vi.fn().mockResolvedValue(toolResponse({ isReceipt: false })) });
    await expect(processReceiptKey(d, KEY, 1)).resolves.toBeUndefined();
    expect(repo.markFailed).toHaveBeenCalledWith(USER, RECEIPT, expect.stringMatching(/receipt/i));
  });

  it("marks the receipt failed straight away when the API rejects the request or the key", async () => {
    for (const status of [400, 401]) {
      const { d, repo } = deps({ send: vi.fn().mockRejectedValue(new AnthropicApiError(status, "rejected")) });
      await expect(processReceiptKey(d, KEY, 1)).resolves.toBeUndefined();
      expect(repo.markFailed).toHaveBeenCalledTimes(1);
    }
  });

  it("rethrows transient errors for SQS to retry, and marks failed on the last attempt", async () => {
    const throttled = new AnthropicApiError(429, "slow down");
    const { d, repo } = deps({ send: vi.fn().mockRejectedValue(throttled) });
    await expect(processReceiptKey(d, KEY, 1)).rejects.toThrow("slow down");
    expect(repo.markFailed).not.toHaveBeenCalled();
    await expect(processReceiptKey(d, KEY, 3)).rejects.toThrow("slow down");
    expect(repo.markFailed).toHaveBeenCalled();
  });
});

describe("SQS handling", () => {
  it("decodes S3 keys and ignores S3 test events", () => {
    expect(objectKeysFromSqsRecord(sqsRecord({ Records: [{ s3: { object: { key: "a%2Fb+c.jpg" } } }] }))).toEqual([
      "a/b c.jpg",
    ]);
    expect(objectKeysFromSqsRecord(sqsRecord({ Event: "s3:TestEvent" }))).toEqual([]);
  });

  it("reports failed messages as partial batch failures", async () => {
    const { d } = deps({ send: vi.fn().mockRejectedValue(new Error("boom")) });
    const res = await handleSqsEvent(d, {
      Records: [sqsRecord({ Records: [{ s3: { object: { key: KEY } } }] })],
    });
    expect(res.batchItemFailures).toEqual([{ itemIdentifier: "m1" }]);
  });
});
