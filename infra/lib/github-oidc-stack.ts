import { CfnOutput, Duration, Stack, type StackProps } from "aws-cdk-lib";
import * as iam from "aws-cdk-lib/aws-iam";
import type { Construct } from "constructs";

export interface GithubOidcStackProps extends StackProps {
  /** "owner/name" of the GitHub repository allowed to deploy. */
  githubRepo: string;
  /**
   * The prefix of the repository's OIDC `sub` claim. Newer repositories use GitHub's immutable
   * form with the owner and repository ids, e.g. "repo:Owner@123/name@456", so a deleted and
   * re-created repo name cannot inherit access. Check yours with:
   *   gh api repos/<owner>/<name>/actions/oidc/customization/sub
   * Defaults to the older name-based form "repo:<owner>/<name>".
   */
  subjectPrefix?: string;
  /** Only runs on this branch can assume the role. */
  branch: string;
  /** The Coinoisseur stage this role may deploy (its stack is Coinoisseur-<stage>). */
  stage: string;
}

/**
 * Lets GitHub Actions deploy one stage without stored AWS keys.
 *
 * Deploy this stack once from a machine with admin credentials:
 *   npm run cdk -- deploy -c component=github-oidc
 * then put the `DeployRoleArn` output in the repository variable AWS_DEPLOY_ROLE_ARN.
 *
 * The role can do very little by itself: it can assume the CDK bootstrap roles (which carry the
 * real deployment permissions), read this stage's stack outputs, and connect to the stage's
 * database as admin to run migrations.
 */
export class GithubOidcStack extends Stack {
  constructor(scope: Construct, id: string, props: GithubOidcStackProps) {
    super(scope, id, props);
    const { githubRepo, branch, stage } = props;
    const subjectPrefix = props.subjectPrefix ?? `repo:${githubRepo}`;

    const provider = new iam.OidcProviderNative(this, "GithubProvider", {
      url: "https://token.actions.githubusercontent.com",
      clientIds: ["sts.amazonaws.com"],
    });

    const role = new iam.Role(this, "DeployRole", {
      roleName: `coinoisseur-github-deploy-${stage}`,
      description: `GitHub Actions deploys of ${githubRepo}@${branch} to the ${stage} stage`,
      maxSessionDuration: Duration.hours(1),
      assumedBy: new iam.WebIdentityPrincipal(provider.oidcProviderArn, {
        StringEquals: {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          // Exactly this repository and branch; pull requests and forks cannot match.
          "token.actions.githubusercontent.com:sub": `${subjectPrefix}:ref:refs/heads/${branch}`,
        },
      }),
    });

    const { account, region } = this;
    // CDK's default bootstrap qualifier. These roles hold the actual CloudFormation / S3 permissions.
    role.addToPolicy(
      new iam.PolicyStatement({
        actions: ["sts:AssumeRole"],
        resources: [`arn:aws:iam::${account}:role/cdk-hnb659fds-*-role-${account}-${region}`],
      }),
    );
    // Stack outputs (the migrate script reads the DSQL endpoint and role ARNs) and the bootstrap version check.
    role.addToPolicy(
      new iam.PolicyStatement({
        actions: ["cloudformation:DescribeStacks"],
        resources: [
          `arn:aws:cloudformation:${region}:${account}:stack/Coinoisseur-${stage}/*`,
          `arn:aws:cloudformation:${region}:${account}:stack/CDKToolkit/*`,
        ],
      }),
    );
    role.addToPolicy(
      new iam.PolicyStatement({
        actions: ["ssm:GetParameter"],
        resources: [`arn:aws:ssm:${region}:${account}:parameter/cdk-bootstrap/hnb659fds/version`],
      }),
    );
    // Migrations run as the database admin. Cluster ids are generated, so scope to this account and region.
    role.addToPolicy(
      new iam.PolicyStatement({
        actions: ["dsql:DbConnectAdmin"],
        resources: [`arn:aws:dsql:${region}:${account}:cluster/*`],
      }),
    );

    new CfnOutput(this, "DeployRoleArn", {
      value: role.roleArn,
      description: "Set as the GitHub repository variable AWS_DEPLOY_ROLE_ARN",
    });
  }
}
