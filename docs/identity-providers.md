# Setting up Google, Apple and Microsoft sign-in

Email + password sign-in works without any of this. Each social provider is optional and is
only created when its block in `infra/lib/config.ts` is filled in.

You need two values from the deployed stack (`npm run cdk -- deploy` prints them, or see the
CloudFormation outputs):

* **`CognitoIdpRedirectUri`**, e.g. `https://coinoisseur-dev.auth.us-east-1.amazoncognito.com/oauth2/idpresponse`.
  Register this as the redirect/return URL with every provider.
* **`CognitoDomain`**, e.g. `https://coinoisseur-dev.auth.us-east-1.amazoncognito.com`.

The providers redirect to Cognito, not to the app: Cognito then redirects to the app's
`/auth/callback`, which is configured automatically.

## Secrets

Client IDs go in `infra/lib/config.ts`. Secrets go in one Secrets Manager secret per stage
(`coinoisseur/<stage>/idp`), which CloudFormation reads at deploy time, so no secret is ever
written to code, the template or a command line. Create it from a file and delete the file:

```bash
# idp.json (do not commit):
# {
#   "googleClientSecret": "...",
#   "applePrivateKey": "-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----",
#   "microsoftClientSecret": "..."
# }
aws secretsmanager create-secret --name coinoisseur/dev/idp --secret-string file://idp.json
rm idp.json
# later changes: aws secretsmanager put-secret-value --secret-id coinoisseur/dev/idp --secret-string file://idp.json
```

Only include the keys for providers you enable. After changing a secret, redeploy so
CloudFormation picks up the new value.

## Google

1. Google Cloud Console → APIs & Services → **OAuth consent screen**: configure the app
   (external), scopes `openid`, `email`, `profile`. Add `amazoncognito.com` as an authorized domain.
2. **Credentials → Create credentials → OAuth client ID** → *Web application*.
   * Authorized JavaScript origin: the `CognitoDomain` value.
   * Authorized redirect URI: the `CognitoIdpRedirectUri` value.
3. Put the client ID in config (`google: { clientId }`) and the secret in `googleClientSecret`.

## Apple

Requires an Apple Developer Program membership.

1. **Identifiers → App IDs**: create one (or use your app's) with *Sign in with Apple* enabled.
2. **Identifiers → Services IDs**: create one (e.g. `com.example.coinoisseur.web`), enable
   *Sign in with Apple*, and configure it:
   * Domains: the Cognito domain host (e.g. `coinoisseur-dev.auth.us-east-1.amazoncognito.com`).
   * Return URL: the `CognitoIdpRedirectUri` value.
3. **Keys**: create a key with *Sign in with Apple*, download the `.p8` file once, and note the Key ID.
4. Config: `apple: { servicesId, teamId, keyId }`; secret: the `.p8` contents as `applePrivateKey`.

Apple shares the user's name only on their first sign-in, and users may choose a private
relay email address.

## Microsoft

Cognito cannot use Microsoft's multi-tenant `common` endpoint (its token issuer varies per
tenant and Cognito rejects the mismatch). The app is configured for **personal Microsoft
accounts** (Outlook.com, Hotmail, Live, Xbox) via the fixed `consumers` tenant.

1. Azure portal → **Microsoft Entra ID → App registrations → New registration**.
   * Supported account types: *Personal Microsoft accounts only*.
   * Redirect URI (Web): the `CognitoIdpRedirectUri` value.
2. **Certificates & secrets → New client secret**; copy the value (not the ID). Note its expiry
   and set a reminder to rotate it.
3. **Token configuration → Add optional claim** → ID token → `email`.
4. Config: `microsoft: { clientId: "<Application (client) ID>", tenant: "consumers" }`;
   secret: `microsoftClientSecret`.

To allow one organization's work/school accounts instead, set `tenant` to that Entra tenant ID
and choose *Accounts in this organizational directory only*. Supporting both personal and many
organizations' accounts needs one provider per tenant.

## Deploy

```bash
npm run cdk -- deploy -c stage=dev
```

The landing page's Get started and Sign in buttons go to `/auth/login`, which redirects to the
hosted login page (styled in `infra/lib/login-branding.ts`). That page lists a "Continue with
Google" button (and Apple / Microsoft ones) for each provider configured on the stage, above the
email form, with no code change. `/auth/login?provider=Google`, `SignInWithApple` or `Microsoft`
skips the page and goes straight to that provider; for one that is not configured it shows a
Cognito error page.

The provider icons on those buttons are attached in the branding only for configured providers
(Cognito rejects an icon for a provider that is not on the pool), so adding a provider to
`identityProviders` in `infra/lib/config.ts` is all that is needed.
