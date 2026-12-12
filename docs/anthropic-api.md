# Reading receipts with Anthropic's API

Each stage chooses which model reads receipts with `receiptModel` in `infra/lib/config.ts`:

```ts
receiptModel: { provider: "anthropic", modelId: "claude-haiku-5-5" },       // Anthropic's API
receiptModel: { provider: "bedrock", inferenceProfileId: "...", foundationModelId: "..." }, // Amazon Bedrock
```

The dev stage uses Anthropic while Bedrock is unavailable on the AWS account. Switching back is a
config change and a deploy. Nothing else in the app depends on the provider.

## One-time setup (Anthropic provider)

1. Create an API key at <https://console.anthropic.com> (Settings, API keys), and add billing.
   Set a monthly spend limit there too.
2. Add the key to the stage's existing Secrets Manager secret (`coinoisseur/dev/idp`) as a new
   field named `anthropicApiKey`:
   * AWS console, Secrets Manager, open the secret, **Retrieve secret value**, **Edit**.
   * Under **Key/value**, choose **Add row**. Key `anthropicApiKey`, value is the key.
   * Leave the other rows (`googleClientSecret`, `turnstileSecretKey`) as they are, then **Save**.
3. Merge to `main`. The dev deploy gives the processor Lambda read access to that secret.

The key is never in the repository, an environment variable or the CloudFormation template. The
processor reads it from Secrets Manager on its first receipt and keeps it for the life of the
container. To rotate it, change the secret value; running containers pick it up as they recycle,
or redeploy to force it.

## What changes for users

Receipt photos are sent to Anthropic's API instead of staying inside AWS. The site's FAQ and
privacy section say so. If you switch back to Bedrock, restore that wording in
`src/components/landing/Faq.tsx` and `Trust.tsx`.

## Checking it works

Upload a receipt on the dev site. In CloudWatch Logs for the processor function, a successful scan
logs `Receipt processed` with `inputTokens` and `outputTokens`. Failures log `Receipt processing
error` with the HTTP status from Anthropic (for example 401 for a wrong key, 429 for rate limits).
Bad requests and rejected keys are marked failed straight away; rate limits and outages are retried
through the queue.
