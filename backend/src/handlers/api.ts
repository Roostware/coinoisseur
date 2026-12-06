import { handle } from "hono/aws-lambda";
import { createApp } from "../app";
import { CognitoAuthClient } from "../auth/cognito";
import { apiEnv, loadRuntimeConfig } from "../config";
import { Repo } from "../data/repo";
import { DsqlDb } from "../lib/db";
import { DynamoKvStore } from "../lib/kv";
import { S3ReceiptStorage } from "../lib/storage";

// Built once per Lambda container and reused across invocations.
const env = apiEnv();
const config = () => loadRuntimeConfig(env.runtimeConfigParam);
const db = new DsqlDb({ endpoint: env.dsqlEndpoint, region: env.region, user: env.dsqlUser });

const app = createApp({
  kv: new DynamoKvStore(env.kvTable),
  repo: new Repo(db),
  storage: new S3ReceiptStorage(env.receiptsBucket),
  auth: new CognitoAuthClient(env.userPoolId, config),
  config,
  originVerify: env.originVerify,
  dailyScanLimit: env.dailyScanLimit,
  log: (msg, data) => console.log(JSON.stringify({ level: "info", msg, ...data })),
});

export const handler = handle(app);
