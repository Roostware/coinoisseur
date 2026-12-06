CREATE TABLE IF NOT EXISTS receipt_items (
  user_id       text    NOT NULL,
  receipt_id    uuid    NOT NULL,
  id            uuid    NOT NULL DEFAULT gen_random_uuid(),
  position      integer NOT NULL,
  description   text    NOT NULL,
  quantity      numeric,
  amount_cents  bigint  NOT NULL,
  PRIMARY KEY (user_id, receipt_id, id)
);
