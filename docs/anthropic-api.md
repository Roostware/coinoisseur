# Reading receipts with Anthropic's API

The receipt processor Lambda sends each photo to Anthropic's Messages API and gets the receipt back
as structured data (a forced `record_receipt` tool call). The model is `receiptModelId` in
`infra/lib/config.ts` (currently `claude-haiku-5-5`), and it applies to every stage.

## One-time setup (per stage)

1. Create an API key at <https://console.anthropic.com> (Settings, API keys), and add billing.
   Set a monthly spend limit there too.
2. Add the key to the stage's existing Secrets Manager secret (`coinoisseur/dev/idp`, and
   `coinoisseur/prod/idp` for prod) as a new field named `anthropicApiKey`:
   * AWS console, Secrets Manager, open the secret, **Retrieve secret value**, **Edit**.
   * Under **Key/value**, choose **Add row**. Key `anthropicApiKey`, value is the key.
   * Leave the other rows (`googleClientSecret`, `turnstileSecretKey`) as they are, then **Save**.
3. Merge to `main`. The dev deploy gives the processor Lambda read access to that secret.

The key is never in the repository, an environment variable or the CloudFormation template. The
processor reads it from Secrets Manager on its first receipt and keeps it for the life of the
container. To rotate it, change the secret value; running containers pick it up as they recycle,
or redeploy to force it.

Use a separate key for prod so the two can be revoked and limited independently.

## What it means for users

Receipt photos are sent to Anthropic's API rather than staying inside AWS. The FAQ
(`src/components/landing/Faq.tsx`) and privacy section (`Trust.tsx`) say so.

## Checking it works

Upload a receipt on the dev site. In CloudWatch Logs for the processor function, a successful scan
logs `Receipt processed` with `inputTokens` and `outputTokens`. Failures log `Receipt processing
error` with the HTTP status from Anthropic (for example 401 for a wrong key, 429 for rate limits).
Bad requests and rejected keys mark the receipt failed straight away; rate limits and outages are
retried through the queue (3 attempts, then the dead-letter queue and its alarm).
