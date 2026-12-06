/**
 * Applies SQL migrations to the stage's Aurora DSQL cluster and (re)applies the
 * least-privilege grants for the Lambda functions.
 *
 *   npm run migrate -- --stage dev [--dry-run]
 *
 * Uses your local AWS credentials (needs dsql:DbConnectAdmin on the cluster and
 * cloudformation:DescribeStacks). Run it after `cdk deploy` and whenever migrations change.
 */
import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DsqlDb } from "../src/lib/db";
import { APP_DB_ROLE, APP_TABLES, splitStatements } from "./sql";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function stackOutputs(stackName: string, region: string): Promise<Record<string, string>> {
  const cfn = new CloudFormationClient({ region });
  const res = await cfn.send(new DescribeStacksCommand({ StackName: stackName }));
  const outputs = res.Stacks?.[0]?.Outputs ?? [];
  return Object.fromEntries(outputs.map((o) => [o.OutputKey ?? "", o.OutputValue ?? ""]));
}

async function main() {
  const stage = arg("stage") ?? "dev";
  const dryRun = process.argv.includes("--dry-run");
  const region = process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "us-east-1";
  const stackName = `Coinoisseur-${stage}`;

  const outputs = await stackOutputs(stackName, region);
  const endpoint = outputs.DsqlEndpoint;
  const roleArns = [outputs.ApiFunctionRoleArn, outputs.ProcessorFunctionRoleArn].filter(Boolean) as string[];
  if (!endpoint || roleArns.length !== 2) throw new Error(`Stack ${stackName} is missing expected outputs`);

  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "migrations");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  const db = new DsqlDb({ endpoint, region, user: "admin" });

  try {
    await db.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`,
    );
    const applied = new Set(
      (await db.query<{ name: string }>(`SELECT name FROM schema_migrations`)).map((r) => r.name),
    );

    for (const file of files) {
      if (applied.has(file)) continue;
      const statements = splitStatements(await readFile(path.join(dir, file), "utf8"));
      console.log(`${dryRun ? "[dry run] " : ""}Applying ${file} (${statements.length} statement(s))`);
      if (dryRun) continue;
      // DSQL: one DDL statement per transaction, and DDL never shares a transaction with DML.
      for (const sql of statements) await db.query(sql);
      await db.query(`INSERT INTO schema_migrations (name) VALUES ($1)`, [file]);
    }

    if (dryRun) return;
    console.log(`Granting ${APP_DB_ROLE} to the Lambda roles`);
    const role = await db.query(`SELECT 1 FROM pg_roles WHERE rolname = $1`, [APP_DB_ROLE]);
    if (role.length === 0) await db.query(`CREATE ROLE ${APP_DB_ROLE} WITH LOGIN`);
    for (const arn of roleArns) {
      if (!/^arn:aws[a-z-]*:iam::\d{12}:role\/[\w+=,.@\/-]+$/.test(arn)) throw new Error(`Bad role ARN ${arn}`);
      try {
        await db.query(`AWS IAM GRANT ${APP_DB_ROLE} TO '${arn}'`);
      } catch (err) {
        if (!/already/i.test(String(err))) throw err;
      }
    }
    try {
      await db.query(`GRANT USAGE ON SCHEMA public TO ${APP_DB_ROLE}`);
    } catch (err) {
      // DSQL treats `public` as a system schema (SQLSTATE 0A000); every role already has USAGE on it.
      if ((err as { code?: string }).code !== "0A000") throw err;
    }
    for (const table of APP_TABLES) {
      await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ${table} TO ${APP_DB_ROLE}`);
    }

    // Verify the app role can actually use what the API needs.
    const [check] = await db.query<{ schema_usage: boolean; tables_ok: boolean }>(
      `SELECT has_schema_privilege($1, 'public', 'USAGE') AS schema_usage,
              bool_and(has_table_privilege($1, t, 'SELECT,INSERT,UPDATE,DELETE')) AS tables_ok
       FROM unnest($2::text[]) AS t`,
      [APP_DB_ROLE, [...APP_TABLES]],
    );
    if (!check?.schema_usage || !check.tables_ok) {
      throw new Error(`${APP_DB_ROLE} is missing privileges: ${JSON.stringify(check)}`);
    }
    console.log(`Done. ${APP_DB_ROLE} has schema usage and table privileges.`);
  } finally {
    await db.close();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
