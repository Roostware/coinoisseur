import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { beforeAll, describe, expect, it } from "vitest";
import { getStageConfig, type StageConfig } from "../lib/config";
import { CoinoisseurStack } from "../lib/coinoisseur-stack";

/** The existing tests assume Bedrock; the Anthropic provider has its own tests below. */
const BEDROCK_MODEL: StageConfig["receiptModel"] = {
  provider: "bedrock",
  inferenceProfileId: "us.amazon.nova-2-lite-v1:0",
  foundationModelId: "amazon.nova-2-lite-v1:0",
};

function synth(overrides: Partial<StageConfig> = {}): Template {
  const app = new App();
  const stack = new CoinoisseurStack(app, "Test", {
    config: { ...getStageConfig("dev"), receiptModel: BEDROCK_MODEL, ...overrides },
    env: { account: "123456789012", region: "us-east-1" },
  });
  return Template.fromStack(stack);
}

describe("CoinoisseurStack", () => {
  let template: Template;
  beforeAll(() => {
    template = synth({
      identityProviders: {
        google: { clientId: "g.apps.googleusercontent.com" },
        apple: { servicesId: "com.example.web", teamId: "TEAM", keyId: "KEY" },
        microsoft: { clientId: "ms-client", tenant: "consumers" },
      },
    });
  }, 120_000);

  it("creates a confidential app client limited to the code grant", () => {
    template.hasResourceProperties("AWS::Cognito::UserPoolClient", {
      GenerateSecret: true,
      AllowedOAuthFlows: ["code"],
      SupportedIdentityProviders: Match.arrayWith(["COGNITO", "Google", "SignInWithApple", "Microsoft"]),
    });
  });

  it("enables the password flow for the server-side email sign-in", () => {
    template.hasResourceProperties("AWS::Cognito::UserPoolClient", {
      ExplicitAuthFlows: Match.arrayWith(["ALLOW_USER_PASSWORD_AUTH"]),
    });
  });

  it("allows Cloudflare Turnstile in the CSP and nowhere else", () => {
    const csp = JSON.stringify(Object.values(template.findResources("AWS::CloudFront::ResponseHeadersPolicy")));
    expect(csp).toContain("frame-src https://challenges.cloudflare.com");
    expect(csp).toMatch(/script-src[^"]*https:\/\/challenges\.cloudflare\.com/);
  });

  it("leaves email sign-up off until Turnstile is configured", () => {
    const off = synth({ turnstile: undefined });
    expect(JSON.stringify(off.toJSON())).not.toContain("TURNSTILE_SECRET_NAME");
    expect(JSON.stringify(off.toJSON())).not.toContain("turnstileSiteKey");
  }, 60_000);

  it("wires Turnstile: public site key to the API, secret read by the trigger at runtime", () => {
    const on = synth({ turnstile: { siteKey: "0x4AAAA-site" } });
    const json = JSON.stringify(on.toJSON());
    expect(json).toContain("turnstileSiteKey");
    expect(json).toContain("0x4AAAA-site");
    on.hasResourceProperties("AWS::Lambda::Function", {
      Environment: { Variables: Match.objectLike({ TURNSTILE_SECRET_NAME: "coinoisseur/dev/idp" }) },
    });
    const policies = Object.values(on.findResources("AWS::IAM::Policy")).map((p) => JSON.stringify(p));
    expect(policies.filter((p) => p.includes("secretsmanager:GetSecretValue" ))).toHaveLength(1);
    // The secret value itself never appears in the template.
    expect(json).not.toContain("turnstileSecretKey");
  }, 60_000);

  it("uses managed login v2 with a branding style", () => {
    template.hasResourceProperties("AWS::Cognito::UserPoolDomain", { ManagedLoginVersion: 2 });
    template.resourceCountIs("AWS::Cognito::ManagedLoginBranding", 1);
  });

  it("only attaches provider icons for providers that exist, and keeps the logo within Cognito's 4:1 limit", () => {
    // With no identity providers, Cognito rejects an icon for a provider that is not on the pool.
    const bare = synth({ identityProviders: {} });
    const [branding] = Object.values(bare.findResources("AWS::Cognito::ManagedLoginBranding"));
    const assets = branding.Properties.Assets as Array<{ Category: string; Bytes: string }>;
    expect(assets.filter((a) => a.Category === "IDP_BUTTON_ICON")).toEqual([]);

    const logo = assets.find((a) => a.Category === "FORM_LOGO")!;
    const svg = Buffer.from(logo.Bytes, "base64").toString();
    const [, w, h] = svg.match(/<svg width="(\d+)" height="(\d+)"/)!;
    expect(Number(w) / Number(h)).toBeLessThanOrEqual(4);
    expect(Number(w) / Number(h)).toBeGreaterThanOrEqual(1);
  }, 60_000);

  it("with only Google configured, attaches just the Google icon and creates the branding after the provider", () => {
    const googleOnly = synth({ identityProviders: { google: { clientId: "g.apps.googleusercontent.com" } } });
    const [branding] = Object.values(googleOnly.findResources("AWS::Cognito::ManagedLoginBranding"));
    const icons = (branding.Properties.Assets as Array<{ Category: string; ResourceId?: string; ColorMode: string }>)
      .filter((a) => a.Category === "IDP_BUTTON_ICON")
      .map((a) => `${a.ResourceId}/${a.ColorMode}`)
      .sort();
    expect(icons).toEqual(["Google/DARK", "Google/LIGHT"]);

    const [googleId] = Object.keys(googleOnly.findResources("AWS::Cognito::UserPoolIdentityProvider"));
    expect(branding.DependsOn).toContain(googleId);
  }, 60_000);

  it("brands managed login with the Midnight Gold theme", () => {
    template.hasResourceProperties("AWS::Cognito::ManagedLoginBranding", {
      UseCognitoProvidedValues: false,
      Settings: Match.objectLike({
        categories: Match.objectLike({ global: Match.objectLike({ colorSchemeMode: "LIGHT" }) }),
        components: Match.objectLike({
          primaryButton: Match.objectLike({
            darkMode: Match.objectLike({ defaults: { backgroundColor: "e9bc22ff", textColor: "1d2027ff" } }),
          }),
        }),
      }),
      Assets: Match.arrayWith([
        Match.objectLike({ Category: "FORM_LOGO", Extension: "SVG" }),
        Match.objectLike({ Category: "IDP_BUTTON_ICON", ResourceId: "Microsoft" }),
      ]),
    });
  });

  it("configures Microsoft with the consumers tenant issuer", () => {
    template.hasResourceProperties("AWS::Cognito::UserPoolIdentityProvider", {
      ProviderName: "Microsoft",
      ProviderType: "OIDC",
      ProviderDetails: Match.objectLike({
        oidc_issuer: "https://login.microsoftonline.com/9188040d-6c67-4c5b-b112-36a304b66dad/v2.0",
      }),
    });
  });

  it("never puts identity-provider secrets in the template", () => {
    const json = JSON.stringify(template.toJSON());
    expect(json).toContain("{{resolve:secretsmanager:coinoisseur/dev/idp:SecretString:googleClientSecret");
    expect(json).toContain("{{resolve:secretsmanager:coinoisseur/dev/idp:SecretString:microsoftClientSecret");
  });

  it("keeps the receipts bucket private, TLS-only and notifying SQS", () => {
    template.hasResourceProperties("AWS::S3::Bucket", {
      BucketName: Match.anyValue(),
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
      CorsConfiguration: { CorsRules: [Match.objectLike({ AllowedMethods: ["POST"] })] },
    });
    template.resourceCountIs("Custom::S3BucketNotifications", 1);
  });

  it("routes /api/* and /auth/* to the HTTP API with caching disabled", () => {
    template.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: Match.objectLike({
        CacheBehaviors: Match.arrayWith([
          Match.objectLike({ PathPattern: "/api/*", AllowedMethods: Match.arrayWith(["POST", "DELETE"]) }),
          Match.objectLike({ PathPattern: "/auth/*" }),
        ]),
      }),
    });
  });

  it("attaches the account-linking pre sign-up trigger with scoped permissions", () => {
    template.hasResourceProperties("AWS::Cognito::UserPool", {
      LambdaConfig: { PreSignUp: Match.anyValue() },
    });
    const linkingPolicies = Object.values(template.findResources("AWS::IAM::Policy"))
      .map((p) => JSON.stringify(p))
      .filter((p) => p.includes("cognito-idp:AdminLinkProviderForUser"));
    expect(linkingPolicies).toHaveLength(1);
    expect(linkingPolicies[0]).toContain("cognito-idp:ListUsers");
    // Scoped to this user pool's ARN, not "*".
    expect(linkingPolicies[0]).toMatch(/"Resource":\{"Fn::GetAtt":\["UserPool[A-Za-z0-9]*","Arn"\]\}/);
    // Microsoft is not trusted for linking unless explicitly enabled.
    template.hasResourceProperties("AWS::Lambda::Function", {
      Environment: { Variables: Match.objectLike({ TRUSTED_EMAIL_PROVIDERS: "" }) },
    });
  });

  it("creates the DSQL cluster and the dead-letter queue alarm", () => {
    template.resourceCountIs("AWS::DSQL::Cluster", 1);
    template.hasResourceProperties("AWS::CloudWatch::Alarm", { AlarmDescription: Match.stringLikeRegexp("all retries") });
  });

  it("grants Bedrock access only to the configured profile and model", () => {
    const policies = template.findResources("AWS::IAM::Policy");
    const statements = Object.values(policies).flatMap(
      (p) => (p as { Properties: { PolicyDocument: { Statement: Array<{ Action: unknown; Resource: unknown }> } } })
        .Properties.PolicyDocument.Statement,
    );
    const bedrock = statements.filter((s) => JSON.stringify(s.Action).includes("bedrock:"));
    expect(bedrock).toHaveLength(1);
    expect(JSON.stringify(bedrock[0]!.Resource)).toContain("inference-profile/us.amazon.nova-2-lite-v1:0");
    expect(JSON.stringify(bedrock[0]!.Resource)).toContain("foundation-model/amazon.nova-2-lite-v1:0");
  });

  it("can read receipts through Anthropic's API instead: no Bedrock grant, key read from Secrets Manager at runtime", () => {
    const t = synth({ receiptModel: { provider: "anthropic", modelId: "claude-haiku-5-5" } });
    const json = JSON.stringify(t.toJSON());
    expect(json).not.toContain("bedrock:InvokeModel");
    t.hasResourceProperties("AWS::Lambda::Function", {
      Environment: {
        Variables: Match.objectLike({
          MODEL_PROVIDER: "anthropic",
          MODEL_ID: "claude-haiku-5-5",
          ANTHROPIC_SECRET_NAME: "coinoisseur/dev/idp",
        }),
      },
    });
    // The processor and the pre sign-up trigger each get a read grant on the stage secret.
    const grants = Object.values(t.findResources("AWS::IAM::Policy")).filter((p) =>
      JSON.stringify(p).includes("secretsmanager:GetSecretValue"),
    );
    expect(grants.length).toBeGreaterThanOrEqual(2);
    expect(json).not.toContain("anthropicApiKey");
  }, 60_000);

  it("synthesizes without identity providers (before the provider apps exist)", () => {
    const t = synth({ identityProviders: {} });
    t.resourceCountIs("AWS::Cognito::UserPoolIdentityProvider", 0);
    t.hasResourceProperties("AWS::Cognito::UserPoolClient", { SupportedIdentityProviders: ["COGNITO"] });
  }, 120_000);

  it("retains data in prod", () => {
    const app = new App();
    const stack = new CoinoisseurStack(app, "Prod", {
      config: getStageConfig("prod"),
      env: { account: "123456789012", region: "us-east-1" },
    });
    const t = Template.fromStack(stack);
    t.hasResource("AWS::DSQL::Cluster", { DeletionPolicy: "Retain", Properties: { DeletionProtectionEnabled: true } });
    t.hasResource("AWS::Cognito::UserPool", { DeletionPolicy: "Retain" });
  }, 120_000);
});
