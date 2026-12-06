-- Aurora DSQL rules followed by every migration:
--   * one DDL statement per statement block (each runs in its own transaction)
--   * no foreign keys, sequences or triggers: ids are UUIDs, relationships are enforced by the API
--   * indexes use CREATE INDEX ASYNC
--   * statements are idempotent (IF NOT EXISTS) so a partially applied file can be re-run
-- Every user-owned table leads its primary key with user_id, so each query is naturally
-- scoped to one user and the API's data layer always filters by it.

CREATE TABLE IF NOT EXISTS users (
  id          text        PRIMARY KEY,   -- Cognito "sub"
  email       text,
  name        text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
