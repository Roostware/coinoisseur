import { App, Tags } from "aws-cdk-lib";
import { getStageConfig } from "../lib/config";
import { CoinoisseurStack } from "../lib/coinoisseur-stack";

// Select a stage with: npm run cdk -- deploy -c stage=prod   (default: dev)
const app = new App();
const stage = (app.node.tryGetContext("stage") as string | undefined) ?? "dev";
const config = getStageConfig(stage);

const stack = new CoinoisseurStack(app, `Coinoisseur-${stage}`, {
  config,
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: config.region },
  terminationProtection: config.retainData,
  description: `Coinoisseur budgeting app (${stage})`,
});
Tags.of(stack).add("app", "coinoisseur");
Tags.of(stack).add("stage", stage);
