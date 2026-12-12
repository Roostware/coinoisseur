/**
 * Per-stage settings. Client IDs are not secrets and live here; client secrets and the
 * Apple private key live in one Secrets Manager secret per stage (see README / docs).
 * A provider is only created when its block is filled in, so the stack deploys before
 * the Google/Apple/Microsoft apps exist.
 */
export interface StageConfig {
  stage: string;
  region: string;
  /** Globally unique (per region) prefix for the Cognito managed login domain. */
  cognitoDomainPrefix: string;
  identityProviders: {
    google?: { clientId: string };
    /** Sign in with Apple: the Services ID, team ID and key ID from the Apple developer portal. */
    apple?: { servicesId: string; teamId: string; keyId: string };
    /**
     * Microsoft via OIDC. Cognito rejects Microsoft's multi-tenant "common" issuer, so this is
     * either "consumers" (personal Outlook/Hotmail/Live accounts) or one Entra tenant ID.
     */
    microsoft?: {
      clientId: string;
      tenant: "consumers" | string;
      /**
       * Link Microsoft sign-ins to an existing account with the same email. Microsoft sends no
       * email_verified flag and advises against trusting its `email` claim for identity, so this
       * is off by default: Microsoft sign-ins then get their own account.
       */
      trustEmailForLinking?: boolean;
    };
  };
  /** Name of the Secrets Manager secret holding googleClientSecret, applePrivateKey, microsoftClientSecret. */
  idpSecretName: string;
  /**
   * Cloudflare Turnstile for email sign-up. `siteKey` is public. The secret key goes in the Secrets
   * Manager secret above as `turnstileSecretKey` (see docs/turnstile.md). Leave unset and email
   * sign-up stays switched off.
   */
  turnstile?: { siteKey: string };
  /** Lets http://localhost:3000 complete sign-in (for `next dev` against this stage). */
  allowLocalhost: boolean;
  /**
   * Which model reads receipts. Bedrock needs an inference profile and the model it routes to (for
   * IAM). Anthropic calls api.anthropic.com directly with a key stored as `anthropicApiKey` in the
   * Secrets Manager secret above (see docs/anthropic-api.md).
   */
  receiptModel:
    | { provider: "bedrock"; inferenceProfileId: string; foundationModelId: string }
    | { provider: "anthropic"; modelId: string };
  dailyScanLimit: number;
  /** Move receipt images to S3 Standard-IA after this many days. */
  receiptsInfrequentAccessAfterDays: number;
  /** Delete receipt images after this many days; undefined keeps them until the user deletes them. */
  receiptsExpireAfterDays?: number;
  /** Keep the database, receipts bucket and user pool if the stack is deleted. */
  retainData: boolean;
  /** Email for alarms (and the budget, if set). Leave undefined to skip notifications. */
  alertEmail?: string;
  monthlyBudgetUsd?: number;
  logRetentionDays: number;
}

/** Microsoft's fixed tenant ID for personal accounts ("consumers"). */
export const MICROSOFT_CONSUMERS_TENANT = "9188040d-6c67-4c5b-b112-36a304b66dad";

const NOVA_2_LITE = {
  provider: "bedrock" as const,
  inferenceProfileId: "us.amazon.nova-2-lite-v1:0",
  foundationModelId: "amazon.nova-2-lite-v1:0",
};

export const STAGES: Record<string, StageConfig> = {
  dev: {
    stage: "dev",
    region: "us-east-1",
    cognitoDomainPrefix: "coinoisseur-dev",
    identityProviders: {
      google: { clientId: "475931444255-a812ehe3m457lenvq5s0bqkt3d43kl7f.apps.googleusercontent.com" },
      // Apple and Microsoft are not offered; see docs/identity-providers.md if that changes:
      // apple: { servicesId: "com.example.coinoisseur.web", teamId: "ABCDE12345", keyId: "XYZ987" },
      // microsoft: { clientId: "00000000-0000-0000-0000-000000000000", tenant: "consumers" },
    },
    idpSecretName: "coinoisseur/dev/idp",
    turnstile: { siteKey: "0x4AAAAAAGjdkjsvVD5VDD6I" },
    allowLocalhost: true,
    // Bedrock is blocked on this AWS account for now, so dev reads receipts through Anthropic's API.
    receiptModel: { provider: "anthropic", modelId: "claude-haiku-5-5" },
    dailyScanLimit: 50,
    receiptsInfrequentAccessAfterDays: 90,
    retainData: false,
    logRetentionDays: 14,
  },
  prod: {
    stage: "prod",
    region: "us-east-1",
    cognitoDomainPrefix: "coinoisseur",
    identityProviders: {},
    idpSecretName: "coinoisseur/prod/idp",
    allowLocalhost: false,
    receiptModel: NOVA_2_LITE,
    dailyScanLimit: 50,
    receiptsInfrequentAccessAfterDays: 90,
    retainData: true,
    monthlyBudgetUsd: 25,
    logRetentionDays: 90,
  },
};

export function getStageConfig(stage: string): StageConfig {
  const config = STAGES[stage];
  if (!config) throw new Error(`Unknown stage "${stage}". Known stages: ${Object.keys(STAGES).join(", ")}`);
  return config;
}
