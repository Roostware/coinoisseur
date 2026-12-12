import * as path from "node:path";
import * as fs from "node:fs";
import {
  ArnFormat,
  CfnOutput,
  Duration,
  Fn,
  RemovalPolicy,
  SecretValue,
  Stack,
  type StackProps,
  aws_apigatewayv2 as apigw,
  aws_apigatewayv2_integrations as integrations,
  aws_budgets as budgets,
  aws_cloudfront as cloudfront,
  aws_cloudfront_origins as origins,
  aws_cloudwatch as cloudwatch,
  aws_cloudwatch_actions as cwActions,
  aws_cognito as cognito,
  aws_dsql as dsql,
  aws_dynamodb as dynamodb,
  aws_iam as iam,
  aws_lambda as lambda,
  aws_lambda_event_sources as eventSources,
  aws_lambda_nodejs as nodejs,
  aws_logs as logs,
  aws_s3 as s3,
  aws_s3_deployment as s3deploy,
  aws_s3_notifications as s3n,
  aws_sns as sns,
  aws_sns_subscriptions as subs,
  aws_sqs as sqs,
  aws_ssm as ssm,
} from "aws-cdk-lib";
import type { Construct } from "constructs";
import { MICROSOFT_CONSUMERS_TENANT, type StageConfig } from "./config";
import { loginBrandingAssets, loginBrandingSettings } from "./login-branding";

const REPO_ROOT = path.join(__dirname, "..", "..");
const BACKEND = path.join(REPO_ROOT, "backend");
/** Output of `next build` (static export). */
const SITE_DIR = path.join(REPO_ROOT, "out");
const LOCAL_DEV_ORIGIN = "http://localhost:3000";
/** Database role the Lambdas log in as; created and mapped to their IAM roles by `npm run migrate`. */
const APP_DB_ROLE = "coinoisseur_app";

export interface CoinoisseurStackProps extends StackProps {
  config: StageConfig;
}

export class CoinoisseurStack extends Stack {
  constructor(scope: Construct, id: string, props: CoinoisseurStackProps) {
    super(scope, id, props);
    const cfg = props.config;
    const dataRemoval = cfg.retainData ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY;

    // Shared secret CloudFront adds to API requests so the API rejects calls that bypass it.
    // Derived from the stack's unique ID: stable across deploys, unknown to outsiders.
    const originVerify = Fn.select(2, Fn.split("/", this.stackId));

    // Fixed names (instead of generated ones) break a dependency cycle:
    // CloudFront -> API -> Lambda -> (bucket CORS needs CloudFront's domain).
    const receiptsBucketName = `coinoisseur-${cfg.stage}-receipts-${this.account}-${this.region}`;
    const runtimeConfigParamName = `/coinoisseur/${cfg.stage}/runtime-config`;

    // ------------------------------------------------------------------ data

    const cluster = new dsql.CfnCluster(this, "Database", {
      deletionProtectionEnabled: cfg.retainData,
      tags: [{ key: "Name", value: `coinoisseur-${cfg.stage}` }],
    });
    cluster.applyRemovalPolicy(dataRemoval);
    const dsqlEndpoint = cluster.attrEndpoint;

    const kvTable = new dynamodb.TableV2(this, "KvTable", {
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      billing: dynamodb.Billing.onDemand(),
      timeToLiveAttribute: "expiresAt",
      // Sessions, sign-in state and rate-limit counters only: safe to lose.
      removalPolicy: RemovalPolicy.DESTROY,
    });

    // ------------------------------------------------------------------ receipt processing pipeline

    const deadLetterQueue = new sqs.Queue(this, "ReceiptsDlq", {
      retentionPeriod: Duration.days(14),
      enforceSSL: true,
    });
    const processorTimeout = Duration.seconds(90);
    const maxAttempts = 3;
    const receiptsQueue = new sqs.Queue(this, "ReceiptsQueue", {
      visibilityTimeout: Duration.seconds(processorTimeout.toSeconds() * 6),
      deadLetterQueue: { queue: deadLetterQueue, maxReceiveCount: maxAttempts },
      enforceSSL: true,
    });

    // ------------------------------------------------------------------ site + CDN (domain needed by auth)

    const siteBucket = new s3.Bucket(this, "SiteBucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
      // Rebuilt from source on every deploy.
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // ------------------------------------------------------------------ Lambda: API (/api/* and /auth/*)

    const commonBundling: nodejs.BundlingOptions = {
      format: nodejs.OutputFormat.ESM,
      target: "node24",
      minify: true,
      sourceMap: true,
      mainFields: ["module", "main"],
      // Bundle the AWS SDK too (the DSQL signer is not in the Lambda runtime) and give
      // CommonJS dependencies such as pg a `require` inside the ESM bundle.
      externalModules: ["pg-native"],
      banner: "import { createRequire } from 'module';const require = createRequire(import.meta.url);",
    };

    const apiLogs = new logs.LogGroup(this, "ApiLogs", {
      retention: cfg.logRetentionDays as logs.RetentionDays,
      removalPolicy: RemovalPolicy.DESTROY,
    });
    const apiFn = new nodejs.NodejsFunction(this, "ApiFunction", {
      entry: path.join(BACKEND, "src", "handlers", "api.ts"),
      depsLockFilePath: path.join(REPO_ROOT, "package-lock.json"),
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 512,
      timeout: Duration.seconds(20),
      logGroup: apiLogs,
      bundling: commonBundling,
      environment: {
        NODE_OPTIONS: "--enable-source-maps",
        RUNTIME_CONFIG_PARAM: runtimeConfigParamName,
        KV_TABLE: kvTable.tableName,
        RECEIPTS_BUCKET: receiptsBucketName,
        DSQL_ENDPOINT: dsqlEndpoint,
        DSQL_USER: APP_DB_ROLE,
        ORIGIN_VERIFY: originVerify,
        DAILY_SCAN_LIMIT: String(cfg.dailyScanLimit),
        // USER_POOL_ID is added after the user pool is created below.
      },
    });
    kvTable.grantReadWriteData(apiFn);
    apiFn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
        resources: [`arn:${this.partition}:s3:::${receiptsBucketName}/receipts/*`],
      }),
    );
    apiFn.addToRolePolicy(new iam.PolicyStatement({ actions: ["dsql:DbConnect"], resources: [cluster.attrResourceArn] }));
    apiFn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["ssm:GetParameter"],
        resources: [`arn:${this.partition}:ssm:${this.region}:${this.account}:parameter${runtimeConfigParamName}`],
      }),
    );

    // ------------------------------------------------------------------ HTTP API

    const httpApi = new apigw.HttpApi(this, "HttpApi", {
      description: `Coinoisseur ${cfg.stage} API (reached through CloudFront only)`,
      createDefaultStage: false,
    });
    const apiStage = httpApi.addStage("DefaultStage", {
      stageName: "$default",
      autoDeploy: true,
      throttle: { rateLimit: 50, burstLimit: 100 },
    });
    const apiIntegration = new integrations.HttpLambdaIntegration("ApiIntegration", apiFn);
    for (const routePath of ["/api/{proxy+}", "/auth/{proxy+}"]) {
      httpApi.addRoutes({ path: routePath, methods: [apigw.HttpMethod.ANY], integration: apiIntegration });
    }
    const apiDomain = `${httpApi.apiId}.execute-api.${this.region}.${this.urlSuffix}`;

    // ------------------------------------------------------------------ CloudFront

    const s3Hosts = [
      `https://${receiptsBucketName}.s3.${this.region}.amazonaws.com`,
      `https://${receiptsBucketName}.s3.amazonaws.com`,
    ].join(" ");
    const securityHeaders = new cloudfront.ResponseHeadersPolicy(this, "SecurityHeaders", {
      securityHeadersBehavior: {
        contentSecurityPolicy: {
          // Next.js static export uses inline bootstrap scripts, hence 'unsafe-inline' for now.
          // Session tokens live in HttpOnly cookies, which injected scripts cannot read.
          contentSecurityPolicy: [
            "default-src 'self'",
            // Cloudflare Turnstile (the sign-up bot check) loads a script, calls back to Cloudflare and runs in an iframe.
            "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
            "style-src 'self' 'unsafe-inline'",
            `img-src 'self' data: blob: ${s3Hosts}`,
            `connect-src 'self' ${s3Hosts} https://challenges.cloudflare.com`,
            "frame-src https://challenges.cloudflare.com",
            "font-src 'self'",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'",
          ].join("; "),
          override: true,
        },
        strictTransportSecurity: {
          accessControlMaxAge: Duration.days(365),
          includeSubdomains: true,
          override: true,
        },
        contentTypeOptions: { override: true },
        frameOptions: { frameOption: cloudfront.HeadersFrameOption.DENY, override: true },
        referrerPolicy: { referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN, override: true },
      },
    });

    // Static export writes /receipts/index.html; map /receipts and /receipts/ to it.
    const rewriteFn = new cloudfront.Function(this, "IndexRewrite", {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(`
function handler(event) {
  var req = event.request;
  var uri = req.uri;
  if (uri.endsWith('/')) { req.uri = uri + 'index.html'; }
  else if (uri.split('/').pop().indexOf('.') === -1) { req.uri = uri + '/index.html'; }
  return req;
}`),
    });

    const apiBehavior: cloudfront.BehaviorOptions = {
      origin: new origins.HttpOrigin(apiDomain, {
        protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY,
        customHeaders: { "x-origin-verify": originVerify },
      }),
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
      cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
      originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
      responseHeadersPolicy: securityHeaders,
    };

    const distribution = new cloudfront.Distribution(this, "Cdn", {
      comment: `Coinoisseur ${cfg.stage}`,
      defaultRootObject: "index.html",
      // Add a custom domain + ACM certificate (us-east-1) here later; minimumProtocolVersion
      // (TLS 1.2) only takes effect with a custom certificate.
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(siteBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        responseHeadersPolicy: securityHeaders,
        functionAssociations: [{ function: rewriteFn, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
      },
      additionalBehaviors: { "/api/*": apiBehavior, "/auth/*": apiBehavior },
    });
    const appOrigin = `https://${distribution.distributionDomainName}`;
    const allowedOrigins = cfg.allowLocalhost ? [appOrigin, LOCAL_DEV_ORIGIN] : [appOrigin];

    // ------------------------------------------------------------------ receipts bucket

    const receiptsBucket = new s3.Bucket(this, "ReceiptsBucket", {
      bucketName: receiptsBucketName,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
      removalPolicy: dataRemoval,
      autoDeleteObjects: !cfg.retainData,
      cors: [
        {
          // Browser uploads use presigned POST; viewing uses presigned GET (<img>, no CORS needed).
          allowedMethods: [s3.HttpMethods.POST],
          allowedOrigins,
          allowedHeaders: ["*"],
          maxAge: 3000,
        },
      ],
      lifecycleRules: [
        { abortIncompleteMultipartUploadAfter: Duration.days(1) },
        {
          prefix: "receipts/",
          transitions: [
            {
              storageClass: s3.StorageClass.INFREQUENT_ACCESS,
              transitionAfter: Duration.days(cfg.receiptsInfrequentAccessAfterDays),
            },
          ],
          ...(cfg.receiptsExpireAfterDays ? { expiration: Duration.days(cfg.receiptsExpireAfterDays) } : {}),
        },
      ],
    });
    receiptsBucket.addEventNotification(s3.EventType.OBJECT_CREATED, new s3n.SqsDestination(receiptsQueue), {
      prefix: "receipts/",
    });

    // ------------------------------------------------------------------ Lambda: receipt processor

    const model = cfg.receiptModel;
    const processorLogs = new logs.LogGroup(this, "ProcessorLogs", {
      retention: cfg.logRetentionDays as logs.RetentionDays,
      removalPolicy: RemovalPolicy.DESTROY,
    });
    const processorFn = new nodejs.NodejsFunction(this, "ProcessorFunction", {
      entry: path.join(BACKEND, "src", "handlers", "processor.ts"),
      depsLockFilePath: path.join(REPO_ROOT, "package-lock.json"),
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 512,
      timeout: processorTimeout,
      logGroup: processorLogs,
      bundling: commonBundling,
      environment: {
        NODE_OPTIONS: "--enable-source-maps",
        RECEIPTS_BUCKET: receiptsBucketName,
        DSQL_ENDPOINT: dsqlEndpoint,
        DSQL_USER: APP_DB_ROLE,
        MODEL_PROVIDER: model.provider,
        MODEL_ID: model.provider === "bedrock" ? model.inferenceProfileId : model.modelId,
        // The function reads the API key from this secret at runtime; it is never an env value.
        ...(model.provider === "anthropic" ? { ANTHROPIC_SECRET_NAME: cfg.idpSecretName } : {}),
        MAX_ATTEMPTS: String(maxAttempts),
      },
    });
    processorFn.addEventSource(
      new eventSources.SqsEventSource(receiptsQueue, {
        batchSize: 5,
        reportBatchItemFailures: true,
        // Caps parallel Bedrock calls (and cost) if many receipts arrive at once.
        maxConcurrency: 5,
      }),
    );
    receiptsBucket.grantRead(processorFn, "receipts/*");
    processorFn.addToRolePolicy(
      new iam.PolicyStatement({ actions: ["dsql:DbConnect"], resources: [cluster.attrResourceArn] }),
    );
    if (model.provider === "bedrock") {
      processorFn.addToRolePolicy(
        new iam.PolicyStatement({
          actions: ["bedrock:InvokeModel"],
          resources: [
            // An inference profile may route to any region in its geography, so both the
            // profile and the underlying model (in every region) must be allowed.
            `arn:${this.partition}:bedrock:${this.region}:${this.account}:inference-profile/${model.inferenceProfileId}`,
            `arn:${this.partition}:bedrock:*::foundation-model/${model.foundationModelId}`,
          ],
        }),
      );
    } else {
      processorFn.addToRolePolicy(
        new iam.PolicyStatement({
          actions: ["secretsmanager:GetSecretValue"],
          // Secrets Manager appends a random suffix to the ARN.
          resources: [Stack.of(this).formatArn({ service: "secretsmanager", resource: "secret", resourceName: `${cfg.idpSecretName}-*`, arnFormat: ArnFormat.COLON_RESOURCE_NAME })],
        }),
      );
    }

    // ------------------------------------------------------------------ Cognito

    const userPool = new cognito.UserPool(this, "UserPool", {
      userPoolName: `coinoisseur-${cfg.stage}`,
      featurePlan: cognito.FeaturePlan.ESSENTIALS,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      keepOriginal: { email: true },
      standardAttributes: {
        email: { required: true, mutable: true },
        fullname: { required: false, mutable: true },
      },
      passwordPolicy: {
        minLength: 12,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: false,
      },
      mfa: cognito.Mfa.OPTIONAL,
      mfaSecondFactor: { otp: true, sms: false },
      // The email people get when they sign up with an email and password.
      userVerification: {
        emailStyle: cognito.VerificationEmailStyle.CODE,
        emailSubject: "Your Coinoisseur verification code",
        emailBody: "Welcome to Coinoisseur. Your verification code is {####}. It expires in 24 hours. If you didn't create an account, you can ignore this email.",
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      deletionProtection: cfg.retainData,
      removalPolicy: dataRemoval,
    });
    apiFn.addEnvironment("USER_POOL_ID", userPool.userPoolId);

    // Pre sign-up trigger: links Google/Apple/Microsoft sign-ins to one account per verified email.
    const preSignUpLogs = new logs.LogGroup(this, "PreSignUpLogs", {
      retention: cfg.logRetentionDays as logs.RetentionDays,
      removalPolicy: RemovalPolicy.DESTROY,
    });
    const preSignUpFn = new nodejs.NodejsFunction(this, "PreSignUpFunction", {
      entry: path.join(BACKEND, "src", "handlers", "presignup.ts"),
      depsLockFilePath: path.join(REPO_ROOT, "package-lock.json"),
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      // Cognito waits at most 5 seconds for a trigger.
      timeout: Duration.seconds(5),
      logGroup: preSignUpLogs,
      bundling: commonBundling,
      environment: {
        NODE_OPTIONS: "--enable-source-maps",
        TRUSTED_EMAIL_PROVIDERS: cfg.identityProviders.microsoft?.trustEmailForLinking ? "Microsoft" : "",
        // The function reads the Turnstile secret key from this secret at runtime; it is never an env value.
        ...(cfg.turnstile ? { TURNSTILE_SECRET_NAME: cfg.idpSecretName } : {}),
      },
    });
    userPool.addTrigger(cognito.UserPoolOperation.PRE_SIGN_UP, preSignUpFn);
    // A separate policy (not the function's default policy) avoids a cycle:
    // user pool -> trigger function, and this policy -> user pool ARN.
    new iam.Policy(this, "PreSignUpPolicy", {
      roles: [preSignUpFn.role!],
      statements: [
        new iam.PolicyStatement({
          actions: [
            "cognito-idp:ListUsers",
            "cognito-idp:AdminCreateUser",
            "cognito-idp:AdminSetUserPassword",
            "cognito-idp:AdminDeleteUser",
            "cognito-idp:AdminLinkProviderForUser",
          ],
          resources: [userPool.userPoolArn],
        }),
        ...(cfg.turnstile
          ? [
              new iam.PolicyStatement({
                actions: ["secretsmanager:GetSecretValue"],
                // Secrets Manager appends a random suffix to the ARN.
                resources: [Stack.of(this).formatArn({ service: "secretsmanager", resource: "secret", resourceName: `${cfg.idpSecretName}-*`, arnFormat: ArnFormat.COLON_RESOURCE_NAME })],
              }),
            ]
          : []),
      ],
    });
    apiFn.addToRolePolicy(
      new iam.PolicyStatement({ actions: ["cognito-idp:DescribeUserPoolClient"], resources: [userPool.userPoolArn] }),
    );

    const domain = userPool.addDomain("LoginDomain", {
      cognitoDomain: { domainPrefix: cfg.cognitoDomainPrefix },
      managedLoginVersion: cognito.ManagedLoginVersion.NEWER_MANAGED_LOGIN,
    });

    const idpSecret = (field: string) => SecretValue.secretsManager(cfg.idpSecretName, { jsonField: field });
    const providers: cognito.UserPoolClientIdentityProvider[] = [cognito.UserPoolClientIdentityProvider.COGNITO];
    const idpConstructs: Construct[] = [];
    const idps = cfg.identityProviders;

    if (idps.google) {
      idpConstructs.push(
        new cognito.UserPoolIdentityProviderGoogle(this, "Google", {
          userPool,
          clientId: idps.google.clientId,
          clientSecretValue: idpSecret("googleClientSecret"),
          scopes: ["openid", "email", "profile"],
          attributeMapping: {
            email: cognito.ProviderAttribute.GOOGLE_EMAIL,
            emailVerified: cognito.ProviderAttribute.GOOGLE_EMAIL_VERIFIED,
            fullname: cognito.ProviderAttribute.GOOGLE_NAME,
            givenName: cognito.ProviderAttribute.GOOGLE_GIVEN_NAME,
            familyName: cognito.ProviderAttribute.GOOGLE_FAMILY_NAME,
          },
        }),
      );
      providers.push(cognito.UserPoolClientIdentityProvider.GOOGLE);
    }

    if (idps.apple) {
      idpConstructs.push(
        new cognito.UserPoolIdentityProviderApple(this, "Apple", {
          userPool,
          clientId: idps.apple.servicesId,
          teamId: idps.apple.teamId,
          keyId: idps.apple.keyId,
          privateKeyValue: idpSecret("applePrivateKey"),
          scopes: ["email", "name"],
          attributeMapping: {
            email: cognito.ProviderAttribute.APPLE_EMAIL,
            emailVerified: cognito.ProviderAttribute.APPLE_EMAIL_VERIFIED,
            fullname: cognito.ProviderAttribute.APPLE_NAME,
            givenName: cognito.ProviderAttribute.APPLE_FIRST_NAME,
            familyName: cognito.ProviderAttribute.APPLE_LAST_NAME,
          },
        }),
      );
      providers.push(cognito.UserPoolClientIdentityProvider.APPLE);
    }

    if (idps.microsoft) {
      const tenant = idps.microsoft.tenant === "consumers" ? MICROSOFT_CONSUMERS_TENANT : idps.microsoft.tenant;
      idpConstructs.push(
        new cognito.UserPoolIdentityProviderOidc(this, "Microsoft", {
          userPool,
          name: "Microsoft",
          clientId: idps.microsoft.clientId,
          // Resolved by CloudFormation from Secrets Manager; the value never enters the template.
          clientSecret: idpSecret("microsoftClientSecret").unsafeUnwrap(),
          issuerUrl: `https://login.microsoftonline.com/${tenant}/v2.0`,
          scopes: ["openid", "email", "profile"],
          attributeRequestMethod: cognito.OidcAttributeRequestMethod.GET,
          attributeMapping: {
            email: cognito.ProviderAttribute.other("email"),
            fullname: cognito.ProviderAttribute.other("name"),
          },
        }),
      );
      providers.push(cognito.UserPoolClientIdentityProvider.custom("Microsoft"));
    }

    const webClient = userPool.addClient("WebClient", {
      userPoolClientName: "web-bff",
      // Confidential client: only the API Lambda (server side) talks to the token endpoint.
      generateSecret: true,
      // The backend signs people in with their email and password server-side (the browser never
      // sees Cognito tokens), which needs the password flow enabled.
      authFlows: { userPassword: true },
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [cognito.OAuthScope.OPENID, cognito.OAuthScope.EMAIL, cognito.OAuthScope.PROFILE],
        callbackUrls: allowedOrigins.map((o) => `${o}/auth/callback`),
        logoutUrls: allowedOrigins.map((o) => `${o}/`),
      },
      supportedIdentityProviders: providers,
      preventUserExistenceErrors: true,
      enableTokenRevocation: true,
      // The app keeps its own server-side session and revokes Cognito's refresh token at sign-in.
      idTokenValidity: Duration.minutes(60),
      accessTokenValidity: Duration.minutes(60),
      refreshTokenValidity: Duration.minutes(60),
    });
    for (const idp of idpConstructs) webClient.node.addDependency(idp);

    // Managed login v2 shows nothing for a client without a branding style. This one carries the
    // Roostware Midnight Gold look so the hosted sign-in pages match the app.
    const loginBranding = new cognito.CfnManagedLoginBranding(this, "LoginBranding", {
      userPoolId: userPool.userPoolId,
      clientId: webClient.userPoolClientId,
      useCognitoProvidedValues: false,
      settings: loginBrandingSettings,
      assets: loginBrandingAssets({ google: !!idps.google, apple: !!idps.apple, microsoft: !!idps.microsoft }),
    });
    // Provider icons attach by provider name, so the providers must exist first.
    for (const idp of idpConstructs) loginBranding.node.addDependency(idp);

    new ssm.StringParameter(this, "RuntimeConfig", {
      parameterName: runtimeConfigParamName,
      description: "Settings the API Lambda reads at cold start (late-bound to avoid a dependency cycle)",
      stringValue: Stack.of(this).toJsonString({
        appOrigin,
        cognitoDomain: domain.baseUrl(),
        clientId: webClient.userPoolClientId,
        providers: [
          ...(idps.google ? ["Google"] : []),
          ...(idps.apple ? ["SignInWithApple"] : []),
          ...(idps.microsoft ? ["Microsoft"] : []),
        ],
        // Public by design. Without it the API refuses email sign-up.
        ...(cfg.turnstile ? { turnstileSiteKey: cfg.turnstile.siteKey } : {}),
        ...(cfg.allowLocalhost ? { localDevOrigin: LOCAL_DEV_ORIGIN } : {}),
      }),
    });

    // ------------------------------------------------------------------ site deployment

    if (fs.existsSync(path.join(SITE_DIR, "index.html"))) {
      // HTML must revalidate; hashed assets under _next/static can be cached forever.
      new s3deploy.BucketDeployment(this, "DeploySite", {
        sources: [s3deploy.Source.asset(SITE_DIR, { exclude: ["_next/static/**"] })],
        destinationBucket: siteBucket,
        exclude: ["_next/static/*"],
        cacheControl: [s3deploy.CacheControl.fromString("public, max-age=0, must-revalidate")],
        distribution,
        distributionPaths: ["/*"],
        prune: true,
        memoryLimit: 512,
      });
      if (fs.existsSync(path.join(SITE_DIR, "_next", "static"))) {
        new s3deploy.BucketDeployment(this, "DeploySiteAssets", {
          sources: [s3deploy.Source.asset(path.join(SITE_DIR, "_next", "static"))],
          destinationBucket: siteBucket,
          destinationKeyPrefix: "_next/static/",
          cacheControl: [s3deploy.CacheControl.fromString("public, max-age=31536000, immutable")],
          // Keep old hashed files so pages already open in browsers keep working.
          prune: false,
          memoryLimit: 512,
        });
      }
    } else {
      console.warn(`[coinoisseur] ${SITE_DIR} not found: run "npm run build" before deploying the site.`);
    }

    // ------------------------------------------------------------------ monitoring

    const alarmTopic = cfg.alertEmail ? new sns.Topic(this, "Alarms") : undefined;
    if (alarmTopic && cfg.alertEmail) alarmTopic.addSubscription(new subs.EmailSubscription(cfg.alertEmail));
    const alarm = (id: string, metric: cloudwatch.IMetric, threshold: number, description: string) => {
      const a = new cloudwatch.Alarm(this, id, {
        metric,
        threshold,
        evaluationPeriods: 1,
        comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
        alarmDescription: description,
      });
      if (alarmTopic) a.addAlarmAction(new cwActions.SnsAction(alarmTopic));
    };
    alarm(
      "DlqAlarm",
      deadLetterQueue.metricApproximateNumberOfMessagesVisible({ period: Duration.minutes(5) }),
      1,
      "Receipts failed processing after all retries",
    );
    alarm("ApiErrorsAlarm", apiFn.metricErrors({ period: Duration.minutes(5) }), 5, "API Lambda errors");
    alarm("ProcessorErrorsAlarm", processorFn.metricErrors({ period: Duration.minutes(5) }), 5, "Processor errors");
    alarm(
      "Api5xxAlarm",
      httpApi.metricServerError({ period: Duration.minutes(5) }),
      5,
      "API Gateway 5xx responses",
    );

    if (cfg.monthlyBudgetUsd && cfg.alertEmail) {
      new budgets.CfnBudget(this, "MonthlyBudget", {
        budget: {
          budgetName: `coinoisseur-${cfg.stage}`,
          budgetType: "COST",
          timeUnit: "MONTHLY",
          budgetLimit: { amount: cfg.monthlyBudgetUsd, unit: "USD" },
        },
        notificationsWithSubscribers: [80, 100].map((threshold) => ({
          notification: {
            notificationType: threshold === 100 ? "FORECASTED" : "ACTUAL",
            comparisonOperator: "GREATER_THAN",
            threshold,
            thresholdType: "PERCENTAGE",
          },
          subscribers: [{ subscriptionType: "EMAIL", address: cfg.alertEmail! }],
        })),
      });
    }

    // ------------------------------------------------------------------ outputs

    new CfnOutput(this, "AppUrl", { value: appOrigin });
    new CfnOutput(this, "ApiStageUrl", { value: apiStage.url });
    new CfnOutput(this, "DsqlEndpoint", { value: dsqlEndpoint });
    new CfnOutput(this, "ApiFunctionRoleArn", { value: apiFn.role!.roleArn });
    new CfnOutput(this, "ProcessorFunctionRoleArn", { value: processorFn.role!.roleArn });
    new CfnOutput(this, "UserPoolId", { value: userPool.userPoolId });
    new CfnOutput(this, "CognitoDomain", { value: domain.baseUrl() });
    new CfnOutput(this, "CognitoIdpRedirectUri", {
      value: `${domain.baseUrl()}/oauth2/idpresponse`,
      description: "Register this redirect URI with Google, Apple and Microsoft",
    });
    new CfnOutput(this, "ReceiptsBucketName", { value: receiptsBucket.bucketName });
  }
}
