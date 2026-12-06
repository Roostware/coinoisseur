-- Monthly summaries and the receipt list filter by user and purchase date.
CREATE INDEX ASYNC IF NOT EXISTS receipts_by_user_date ON receipts (user_id, purchase_date);
