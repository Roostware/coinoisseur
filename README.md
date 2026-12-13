# Coinoisseur

A budgeting app: scan receipts, have them read automatically, and track spending against
monthly category budgets. Serverless on AWS, pay-per-use, no servers or VPC to manage.

## Architecture

```
              Route 53 (optional custom domain) → CloudFront (HTTPS, security headers)
                 ├── /*       → S3: static Next.js export (out/)
                 └── /api/*, /auth/* → API Gateway HTTP API → Lambda "Api" (Hono)
                                          ├── DynamoDB: sessions, sign-in state, scan limits
                                          ├── Aurora DSQL: users, categories/budgets, receipts
                                          ├── S3 receipts bucket: presigned upload / view links
                                          └── Cognito: managed login (email+password, Google,
                                                       Apple, Microsoft)
 Browser ── presigned POST ──► S3 receipts/{userId}/{receiptId}.jpg
                                   └─ ObjectCreated ─► SQS (+ DLQ) ─► Lambda "Processor"
                                                                        └─ Anthropic API (Claude Haiku 5.5)
                                                                           → DSQL
```

* **Server-side sessions.** The API Lambda runs the OAuth code + PKCE flow against Cognito as a
  confidential client, then issues its own `__Host-session` cookie (HttpOnly, Secure,
  SameSite=Lax). Tokens never reach browser JavaScript; only a hash of the session token is
  stored. Writes require an `x-csrf: 1` header. Logging out deletes the session immediately.
* **Account linking.** A Cognito pre sign-up trigger (`backend/src/auth/linking.ts`) links a
  Google or Apple sign-in to the existing account with the same verified email (creating that
  account if needed), so each person has one account however they sign in. Unconfirmed
  sign-ups claiming the address are deleted rather than linked. Microsoft sign-ins are not
  linked unless `trustEmailForLinking` is enabled, because Microsoft does not mark emails as
  verified.
* **Per-user data isolation** is enforced in `backend/src/data/repo.ts`: every query filters by
  the session's user id (Aurora DSQL has no row-level security). Every table's primary key
  starts with `user_id`.
* **Receipt scanning** runs asynchronously: the page polls the receipt until it is `PROCESSED`
  or `FAILED`. Failed receipts can be filled in manually. Per-user daily scan limit (default 50)
  caps model spend.
* **No VPC**, so no NAT gateway cost. The API only answers requests that carry CloudFront's
  secret origin header.

## Repository layout

| Path | What |
|---|---|
| `src/` | Next.js frontend (static export; data fetched in the browser with SWR) |
| `mobile/` | Android app (Expo / React Native); see [mobile/README.md](mobile/README.md) |
| `shared/types.ts` | API types shared by frontend and backend |
| `backend/src/app.ts` | API + auth routes (Hono) |
| `backend/src/receipts/` | S3 key layout, receipt extraction (Anthropic API), SQS processor |
| `backend/migrations/` | DSQL schema (one DDL per statement, no foreign keys, `CREATE INDEX ASYNC`) |
| `backend/scripts/migrate.ts` | Applies migrations and the least-privilege DB grants |
| `infra/` | AWS CDK app (`infra/lib/coinoisseur-stack.ts`, per-stage settings in `infra/lib/config.ts`) |
| `docs/identity-providers.md` | Setting up Google, Apple and Microsoft sign-in |
| `docs/turnstile.md` | Setting up the Cloudflare Turnstile check on email sign-up |

## Commands

```bash
npm install
npm run lint && npm run typecheck && npm test   # all checks
npm run build                                   # static export to out/
```

## Deploying

Prerequisites: Node 22+, AWS CLI v2 with credentials for the target account.

```bash
# one-time per account/region
npm run cdk -- bootstrap aws://<ACCOUNT_ID>/us-east-1

# every deploy (dev stage by default; add `-c stage=prod` for production)
npm run build
npm run cdk -- diff -c stage=dev
npm run cdk -- deploy -c stage=dev

# after the first deploy and whenever backend/migrations changes
npm run migrate -- --stage dev
```

The `AppUrl` output is the site. `migrate` creates the tables and the `coinoisseur_app` database
role mapped to the two Lambda roles; the app returns errors until it has run once.

Sign-in with email + password works right after the first deploy. To add Google, Apple and
Microsoft, follow [docs/identity-providers.md](docs/identity-providers.md).

### CI/CD (GitHub Actions)

* **Pull requests** run `.github/workflows/ci.yml`: lint, typecheck, tests, the static build and a
  CDK synth of the dev and prod stacks. It needs no AWS access.
* **A push to `main`** runs `.github/workflows/deploy-dev.yml`: the same checks, then it deploys
  the **dev** stack, applies migrations, and smoke-tests the site. There is no automatic prod deploy.
  Deploys never overlap, and a newer push waits for the running one.
* **No AWS keys are stored in GitHub.** The workflow signs in through GitHub's OIDC to a role that
  only runs on `Roostware/coinoisseur` pushes to `main`. That role can do little itself: it
  assumes the CDK bootstrap roles, reads the dev stack's outputs, and connects to the dev database
  as admin for migrations.

One-time setup (from a machine with admin AWS credentials):

```bash
npm ci
npm run cdk -- deploy -c component=github-oidc     # creates the OIDC provider and deploy role
```

Copy the `DeployRoleArn` output into the repository variable `AWS_DEPLOY_ROLE_ARN`
(GitHub → Settings → Secrets and variables → Actions → **Variables**). It is not a secret.

Recommended repository settings: protect `main` (require a pull request and the `Lint, typecheck,
test, build, synth` check), because anyone who can push to `main` can deploy to dev.

Deploying by hand (`npm run deploy`) still works for emergencies, but prefer merging to `main`
so what is in AWS always matches what is in git.

### Before going to production

* Cognito sends verification emails from its shared default sender, limited to a small daily
  quota. Configure Amazon SES and the user pool's `email` setting before real users sign up.
* Set `alertEmail` (and `monthlyBudgetUsd`) for the prod stage in `infra/lib/config.ts`.
* Add a custom domain: an ACM certificate in us-east-1, `domainNames`/`certificate` on the
  distribution, and the new origin in the Cognito callback/logout URLs.

## Local development

Run the frontend locally against the deployed **dev** stack (its API, database and sign-in):

```bash
COINOISSEUR_API_ORIGIN=https://<dev AppUrl domain> npm run dev
```

`next dev` proxies `/api` and `/auth` to the dev stack, and the dev stage allows
`http://localhost:3000` as a sign-in redirect. Use Chrome or Firefox: they accept `Secure`
cookies on `http://localhost`; Safari does not.

## Costs

Everything is pay-per-use. At low traffic, the main cost is the model that reads receipts: roughly
a twentieth of a cent per receipt with Claude Haiku 5.5 through Anthropic's API (billed by
Anthropic, not AWS). Change the model in `infra/lib/config.ts` (`receiptModelId`; see
[docs/anthropic-api.md](docs/anthropic-api.md)). Aurora DSQL, DynamoDB,
Lambda, Cognito (Essentials) and S3 have free allowances that cover early usage.
