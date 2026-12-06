import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import type { SQSEvent } from "aws-lambda";
import { processorEnv } from "../config";
import { Repo } from "../data/repo";
import { DsqlDb } from "../lib/db";
import { S3ReceiptStorage } from "../lib/storage";
import { handleSqsEvent } from "../receipts/processor";

const env = processorEnv();
const bedrock = new BedrockRuntimeClient({ maxAttempts: 4, retryMode: "adaptive" });
const db = new DsqlDb({ endpoint: env.dsqlEndpoint, region: env.region, user: env.dsqlUser });

const deps = {
  repo: new Repo(db),
  storage: new S3ReceiptStorage(env.receiptsBucket),
  converse: (input: ConstructorParameters<typeof ConverseCommand>[0]) => bedrock.send(new ConverseCommand(input)),
  modelId: env.bedrockModelId,
  maxAttempts: Number(process.env.MAX_ATTEMPTS ?? "3"),
  log: (msg: string, data?: Record<string, unknown>) => console.log(JSON.stringify({ level: "info", msg, ...data })),
};

export const handler = (event: SQSEvent) => handleSqsEvent(deps, event);
