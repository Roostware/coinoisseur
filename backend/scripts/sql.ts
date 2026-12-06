/** Database role the Lambdas log in as (mapped to their IAM roles by the migrate script). */
export const APP_DB_ROLE = "coinoisseur_app";

/** Tables the app role may read and write. schema_migrations is deliberately excluded. */
export const APP_TABLES = ["users", "categories", "receipts", "receipt_items"] as const;

/** Splits a migration file into statements, dropping `--` comments and blank statements. */
export function splitStatements(sql: string): string[] {
  return sql
    .split("\n")
    .map((line) => {
      const idx = line.indexOf("--");
      return idx >= 0 ? line.slice(0, idx) : line;
    })
    .join("\n")
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}
