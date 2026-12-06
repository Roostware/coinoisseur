-- A category doubles as a budget line: monthly_limit_cents is its recurring monthly budget.
CREATE TABLE IF NOT EXISTS categories (
  user_id              text        NOT NULL,
  id                   uuid        NOT NULL DEFAULT gen_random_uuid(),
  name                 text        NOT NULL,
  color                text        NOT NULL,
  monthly_limit_cents  bigint,
  created_at           timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);
