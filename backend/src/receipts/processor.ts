import type { ConverseCommandInput, ConverseCommandOutput } from "@aws-sdk/client-bedrock-runtime";
import type { SQSBatchResponse, SQSEvent, SQSRecord } from "aws-lambda";
import { ZodError } from "zod";
import type { Category } from "../../../shared/types";
import type { ReceiptStorage } from "../lib/storage";
import {
  buildConverseRequest,
  extractToolInput,
  matchCategory,
  NotAReceiptError,
  normalizeExtraction,
  type ExtractedReceipt,
} from "./extraction";
import { parseReceiptImageKey } from "./keys";

export interface ProcessorRepo {
  claimForProcessing(userId: string, id: string): Promise<boolean>;
  listCategories(userId: string): Promise<Category[]>;
  saveExtraction(userId: string, id: string, ex: ExtractedReceipt, categoryId: string | null, raw: string): Promise<void>;
  markFailed(userId: string, id: string, message: string): Promise<void>;
}

export interface ProcessorDeps {
  repo: ProcessorRepo;
  storage: Pick<ReceiptStorage, "read">;
  converse: (input: ConverseCommandInput) => Promise<ConverseCommandOutput>;
  modelId: string;
  /** Matches the queue's maxReceiveCount: on the last attempt the receipt is marked FAILED. */
  maxAttempts: number;
  log?: (msg: string, data?: Record<string, unknown>) => void;
}

/** Errors that will not succeed on retry: record them on the receipt and stop. */
function isPermanent(err: unknown): boolean {
  if (err instanceof NotAReceiptError || err instanceof ZodError) return true;
  const name = (err as { name?: string } | null)?.name;
  return name === "ValidationException" || name === "AccessDeniedException";
}

function userMessage(err: unknown): string {
  if (err instanceof NotAReceiptError) return err.message;
  if (err instanceof ZodError) return "Couldn't read this receipt. Please enter the details manually.";
  return "Processing failed. Please try again or enter the details manually.";
}

/** S3 event notifications URL-encode keys (spaces become '+'). */
export function objectKeysFromSqsRecord(record: SQSRecord): string[] {
  const body = JSON.parse(record.body) as { Event?: string; Records?: Array<{ s3?: { object?: { key?: string } } }> };
  if (body.Event === "s3:TestEvent") return [];
  return (body.Records ?? [])
    .map((r) => r.s3?.object?.key)
    .filter((k): k is string => typeof k === "string")
    .map((k) => decodeURIComponent(k.replace(/\+/g, " ")));
}

export async function processReceiptKey(deps: ProcessorDeps, key: string, attempt: number): Promise<void> {
  const log = deps.log ?? (() => undefined);
  const ids = parseReceiptImageKey(key);
  if (!ids) {
    log("Skipping unexpected object key", { key });
    return;
  }
  const { userId, receiptId } = ids;
  if (!(await deps.repo.claimForProcessing(userId, receiptId))) {
    log("Receipt missing or already processed", { receiptId });
    return;
  }
  try {
    const [object, categories] = await Promise.all([deps.storage.read(key), deps.repo.listCategories(userId)]);
    const request = buildConverseRequest({
      modelId: deps.modelId,
      image: object.bytes,
      contentType: object.contentType ?? "image/jpeg",
      categoryNames: categories.map((c) => c.name),
    });
    const response = await deps.converse(request);
    const toolInput = extractToolInput(response);
    const extraction = normalizeExtraction(toolInput);
    const categoryId = matchCategory(extraction.suggestedCategory, categories);
    await deps.repo.saveExtraction(userId, receiptId, extraction, categoryId, JSON.stringify(toolInput));
    log("Receipt processed", {
      receiptId,
      inputTokens: response.usage?.inputTokens,
      outputTokens: response.usage?.outputTokens,
    });
  } catch (err) {
    const permanent = isPermanent(err);
    log("Receipt processing error", { receiptId, permanent, attempt, error: String(err) });
    if (permanent || attempt >= deps.maxAttempts) {
      await deps.repo.markFailed(userId, receiptId, userMessage(err));
      if (permanent) return;
    }
    throw err; // retried by SQS; after maxAttempts the message lands in the dead-letter queue
  }
}

export async function handleSqsEvent(deps: ProcessorDeps, event: SQSEvent): Promise<SQSBatchResponse> {
  const failures: SQSBatchResponse["batchItemFailures"] = [];
  for (const record of event.Records) {
    const attempt = Number(record.attributes.ApproximateReceiveCount ?? "1");
    try {
      for (const key of objectKeysFromSqsRecord(record)) {
        await processReceiptKey(deps, key, attempt);
      }
    } catch {
      failures.push({ itemIdentifier: record.messageId });
    }
  }
  return { batchItemFailures: failures };
}
