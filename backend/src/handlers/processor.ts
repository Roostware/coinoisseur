import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";
import type { SQSEvent } from "aws-lambda";
import { processorEnv } from "../config";
import { Repo } from "../data/repo";
import { DsqlDb } from "../lib/db";
import { S3ReceiptStorage } from "../lib/storage";
import { createAnthropicClient } from "../receipts/anthropic";
import { handleSqsEvent, type ProcessorDeps } from "../receipts/processor";

const env = processorEnv();
const db = new DsqlDb({ endpoint: env.dsqlEndpoint, region: env.region, user: env.dsqlUser });

/**
 * Anthropic API key, read from the stage's Secrets Manager secret (JSON field `anthropicApiKey`)
 * on first use and kept for the life of the container. It is never placed in an environment variable.
 */
let anthropicKey: Promise<string> | undefined;
function loadAnthropicKey(): Promise<string> {
  anthropicKey ??= new SecretsManagerClient({})
    .send(new GetSecretValueCommand({ SecretId: env.anthropicSecretName }))
    .then((res) => {
      const key = (JSON.parse(res.SecretString ?? "{}") as { anthropicApiKey?: string }).anthropicApiKey;
      if (!key) throw new Error("The secret has no anthropicApiKey field");
      return key;
    })
    .catch((err: unknown) => {
      anthropicKey = undefined; // try again on the next receipt
      throw err;
    });
  return anthropicKey;
}

const deps: ProcessorDeps = {
  repo: new Repo(db),
  storage: new S3ReceiptStorage(env.receiptsBucket),
  send: createAnthropicClient(loadAnthropicKey),
  modelId: env.modelId,
  maxAttempts: Number(process.env.MAX_ATTEMPTS ?? "3"),
  log: (msg: string, data?: Record<string, unknown>) => console.log(JSON.stringify({ level: "info", msg, ...data })),
};

export const handler = (event: SQSEvent) => handleSqsEvent(deps, event);
