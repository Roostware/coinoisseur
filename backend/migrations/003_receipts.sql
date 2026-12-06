CREATE TABLE IF NOT EXISTS receipts (
  user_id         text        NOT NULL,
  id              uuid        NOT NULL,
  status          text        NOT NULL,          -- PENDING | PROCESSING | PROCESSED | FAILED
  image_key       text        NOT NULL,
  content_type    text        NOT NULL,
  merchant        text,
  purchase_date   date,
  total_cents     bigint,
  tax_cents       bigint,
  currency        text        NOT NULL DEFAULT 'USD',
  category_id     uuid,
  notes           text,
  raw_extraction  text,                          -- model output (JSON text) kept for auditing
  error           text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);
