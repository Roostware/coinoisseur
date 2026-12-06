import { App } from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { describe, expect, it } from "vitest";
import { GithubOidcStack } from "../lib/github-oidc-stack";

function synth(subjectPrefix?: string): Template {
  const stack = new GithubOidcStack(new App(), "Test", {
    githubRepo: "Roostware/coinoisseur",
    branch: "main",
    stage: "dev",
    subjectPrefix,
    env: { account: "123456789012", region: "us-east-1" },
  });
  return Template.fromStack(stack);
}

function trustOf(t: Template): string {
  const [role] = Object.values(t.findResources("AWS::IAM::Role"));
  return JSON.stringify(role!.Properties.AssumeRolePolicyDocument);
}

describe("GithubOidcStack", () => {
  const template = synth();

  it("defaults to the name-based subject, and supports GitHub's immutable id-based subject", () => {
    expect(trustOf(template)).toContain('"token.actions.githubusercontent.com:sub":"repo:Roostware/coinoisseur:ref:refs/heads/main"');
    expect(trustOf(synth("repo:Roostware@316782423/coinoisseur@1485950186"))).toContain(
      '"token.actions.githubusercontent.com:sub":"repo:Roostware@316782423/coinoisseur@1485950186:ref:refs/heads/main"',
    );
  });

  it("trusts GitHub's OIDC provider for exactly one repository and branch", () => {
    template.hasResourceProperties("AWS::IAM::OIDCProvider", {
      Url: "https://token.actions.githubusercontent.com",
      ClientIdList: ["sts.amazonaws.com"],
    });
    const trust = trustOf(template);
    expect(trust).toContain('"token.actions.githubusercontent.com:aud":"sts.amazonaws.com"');
    // An exact match (StringEquals), never a wildcard that pull requests or forks could satisfy.
    expect(trust).not.toContain("StringLike");
    expect(trust).not.toContain("*");
  });

  it("only allows assuming the CDK bootstrap roles, reading this stage's stack and migrating its database", () => {
    const statements = Object.values(template.findResources("AWS::IAM::Policy")).flatMap(
      (p) => (p as { Properties: { PolicyDocument: { Statement: Array<{ Action: string | string[]; Resource: unknown }> } } })
        .Properties.PolicyDocument.Statement,
    );
    const actions = statements.flatMap((s) => (Array.isArray(s.Action) ? s.Action : [s.Action])).sort();
    expect(actions).toEqual(["cloudformation:DescribeStacks", "dsql:DbConnectAdmin", "ssm:GetParameter", "sts:AssumeRole"]);
    const assume = statements.find((s) => s.Action === "sts:AssumeRole")!;
    expect(JSON.stringify(assume.Resource)).toContain("role/cdk-hnb659fds-*-role-123456789012-us-east-1");
    for (const s of statements) expect(JSON.stringify(s.Resource)).not.toBe('"*"');
  });

  it("limits the session to one hour and names the role per stage", () => {
    template.hasResourceProperties("AWS::IAM::Role", {
      RoleName: "coinoisseur-github-deploy-dev",
      MaxSessionDuration: 3600,
    });
  });
});
