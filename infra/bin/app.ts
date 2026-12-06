import { App, Tags } from "aws-cdk-lib";
import { getStageConfig } from "../lib/config";
import { CoinoisseurStack } from "../lib/coinoisseur-stack";
import { GithubOidcStack } from "../lib/github-oidc-stack";

// Select a stage with: npm run cdk -- deploy -c stage=prod   (default: dev)
// One-time CI setup:    npm run cdk -- deploy -c component=github-oidc
const app = new App();
const stage = (app.node.tryGetContext("stage") as string | undefined) ?? "dev";
const config = getStageConfig(stage);
const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: config.region };

if (app.node.tryGetContext("component") === "github-oidc") {
  // Only the stage that GitHub Actions deploys automatically (dev) gets a deploy role.
  new GithubOidcStack(app, `Coinoisseur-github-${stage}`, {
    githubRepo: "Roostware/coinoisseur",
    // This repository issues GitHub's immutable subject claims (owner and repo ids included).
    subjectPrefix: "repo:Roostware@316782423/coinoisseur@1485950186",
    branch: "main",
    stage,
    env,
    description: `GitHub Actions deploy role for Coinoisseur (${stage})`,
  });
} else {
  const stack = new CoinoisseurStack(app, `Coinoisseur-${stage}`, {
    config,
    env,
    terminationProtection: config.retainData,
    description: `Coinoisseur budgeting app (${stage})`,
  });
  Tags.of(stack).add("app", "coinoisseur");
  Tags.of(stack).add("stage", stage);
}
