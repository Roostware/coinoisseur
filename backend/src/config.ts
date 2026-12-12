import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { z } from "zod";
import { IDENTITY_PROVIDERS } from "../../shared/types";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

/** Static settings for the API Lambda, passed as environment variables by CDK. */
export function apiEnv() {
  return {
    region: required("AWS_REGION"),
    runtimeConfigParam: required("RUNTIME_CONFIG_PARAM"),
    userPoolId: required("USER_POOL_ID"),
    kvTable: required("KV_TABLE"),
    receiptsBucket: required("RECEIPTS_BUCKET"),
    dsqlEndpoint: required("DSQL_ENDPOINT"),
    dsqlUser: required("DSQL_USER"),
    originVerify: required("ORIGIN_VERIFY"),
    dailyScanLimit: Number(process.env.DAILY_SCAN_LIMIT ?? "50"),
  };
}

/** Static settings for the receipt-processing Lambda. */
export function processorEnv() {
  const provider = process.env.MODEL_PROVIDER ?? "bedrock";
  if (provider !== "bedrock" && provider !== "anthropic") throw new Error(`Unknown MODEL_PROVIDER ${provider}`);
  return {
    region: required("AWS_REGION"),
    receiptsBucket: required("RECEIPTS_BUCKET"),
    dsqlEndpoint: required("DSQL_ENDPOINT"),
    dsqlUser: required("DSQL_USER"),
    /** Which service reads the receipt: Bedrock, or Anthropic's API directly. */
    modelProvider: provider,
    /** A Bedrock inference profile ID, or an Anthropic model ID. */
    modelId: required("MODEL_ID"),
    /** Secrets Manager secret holding `anthropicApiKey` (only for the anthropic provider). */
    anthropicSecretName: provider === "anthropic" ? required("ANTHROPIC_SECRET_NAME") : undefined,
  };
}

/**
 * Settings that only exist after CloudFront and the Cognito app client are created.
 * They live in one SSM parameter (written by CloudFormation) instead of environment
 * variables, which breaks the CloudFront -> API -> Lambda -> Cognito client -> CloudFront cycle.
 */
export const runtimeConfigSchema = z.object({
  /** Public origin of the app, e.g. https://d123.cloudfront.net */
  appOrigin: z.url(),
  /** Cognito managed login base URL, e.g. https://prefix.auth.us-east-1.amazoncognito.com */
  cognitoDomain: z.url(),
  clientId: z.string().min(1),
  /** Extra origin allowed for sign-in redirects during local development (dev stage only). */
  localDevOrigin: z.url().optional(),
  /** Social providers that are set up on the user pool (the sign-in pages offer a button for each). */
  providers: z.array(z.enum(IDENTITY_PROVIDERS)).default([]),
  /** Public Cloudflare Turnstile site key. Absent means email sign-up is turned off. */
  turnstileSiteKey: z.string().min(1).optional(),
});
export type RuntimeConfig = z.infer<typeof runtimeConfigSchema>;

let cached: Promise<RuntimeConfig> | undefined;

export function loadRuntimeConfig(paramName: string, ssm = new SSMClient({})): Promise<RuntimeConfig> {
  cached ??= ssm
    .send(new GetParameterCommand({ Name: paramName }))
    .then((res) => runtimeConfigSchema.parse(JSON.parse(res.Parameter?.Value ?? "{}")))
    .catch((err: unknown) => {
      cached = undefined; // retry on the next request
      throw err;
    });
  return cached;
}
