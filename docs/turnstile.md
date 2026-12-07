# Cloudflare Turnstile (email sign-up bot check)

People can create an account with an email and password on the app's own `/signup/` page. That form
carries a [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) check so bots can't
mass-create accounts. Google, Apple and Microsoft sign-in don't need it.

**Until you do the setup below, email sign-up is switched off** (the page says so and the API
refuses it). Existing accounts and social sign-in keep working.

## How it works

1. The sign-up page renders the Turnstile widget (action `signup`) and sends the token with the form.
2. The API passes the token to Cognito as `ClientMetadata`.
3. Cognito's **pre sign-up Lambda** verifies the token with Cloudflare's `siteverify` and refuses the
   sign-up if it is missing, invalid, expired, reused or from a different action.

The check lives in the trigger, not the API route, on purpose: every email sign-up has to pass
through it, including ones sent straight to the Cognito API, so it can't be bypassed. (A token can
be verified only once, so it is verified in exactly one place.) If Cloudflare is unreachable or the
secret is missing, sign-ups fail closed.

## Setup (once per stage)

1. In the Cloudflare dashboard go to **Turnstile → Add widget**.
   - Hostnames: the stage's CloudFront domain (for example `dxxxx.cloudfront.net`) or its custom
     domain. For the dev stage also add `localhost`.
   - Widget mode: **Managed**.
2. Copy the **site key** into `infra/lib/config.ts`:

   ```ts
   turnstile: { siteKey: "0x4AAAA..." },
   ```

   The site key is public.
3. Add the **secret key** to the stage's Secrets Manager secret (the same `coinoisseur/<stage>/idp`
   secret that holds the provider secrets) as a new JSON field named `turnstileSecretKey`:

   ```sh
   aws secretsmanager get-secret-value --secret-id coinoisseur/dev/idp --query SecretString --output text
   # add "turnstileSecretKey": "0x4AAAA..." to that JSON, then:
   aws secretsmanager put-secret-value --secret-id coinoisseur/dev/idp --secret-string '<the updated JSON>'
   ```

   The secret key is never put in the CloudFormation template or a Lambda environment variable. The
   trigger reads it at runtime and keeps it only in memory.
4. Deploy: `npm run deploy` (or your usual `cdk deploy`).

## Testing without a real widget

Cloudflare publishes [dummy keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/):
site key `1x00000000000000000000AA` with secret `1x0000000000000000000000000000000AA` always passes. Use
them only in a throwaway stage: the widget shows a "for testing only" banner.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Sign-up page says "Email sign-up isn't available right now" | `turnstile.siteKey` isn't set in `config.ts`, or the deploy hasn't run. |
| "Email sign-up isn't available" error after submitting | The secret is missing or has no `turnstileSecretKey` field (check the pre sign-up Lambda's logs). |
| "We couldn't confirm you're human" every time | Site key and secret key belong to different widgets, or the hostname isn't on the widget. |
| The widget never appears | A browser extension or network blocks `challenges.cloudflare.com`, or the CSP in the stack was edited. |

Not covered: forgot-password has no Turnstile. Cognito already throttles it, but it can be added the
same way if reset emails get abused.
