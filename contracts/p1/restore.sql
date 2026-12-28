-- Restore a separate metadata table, leaving Goldsky and the web view intact.
-- Run with psql from the project root, against a recovery database.
BEGIN;
CREATE SCHEMA IF NOT EXISTS underflow_recovery;
REVOKE ALL ON SCHEMA underflow_recovery FROM PUBLIC;
CREATE TABLE IF NOT EXISTS underflow_recovery.receipts (
  transaction_hash text NOT NULL CHECK (transaction_hash ~ '^0x[0-9a-f]{64}$'),
  log_index bigint NOT NULL CHECK(log_index >= 0),
  block_number bigint NOT NULL CHECK(block_number >= 149619150),
  block_hash text NOT NULL CHECK(block_hash ~ '^0x[0-9a-f]{64}$'),
  token_address text NOT NULL CHECK(lower(token_address) IN ('0xbd875fbc6048461f703691793049da082cef9e78','0xb191e604198ce3b69cdaf876e920fb741bc72d6f')),
  from_address text NOT NULL, to_address text NOT NULL,
  amount_handle text NOT NULL CHECK(amount_handle ~ '^0x[0-9a-fA-F]{64}$'),
  PRIMARY KEY(transaction_hash,log_index)
);
REVOKE ALL ON underflow_recovery.receipts FROM PUBLIC;
CREATE TEMP TABLE snapshot(line text) ON COMMIT DROP;
\copy snapshot FROM '.local/recovered-receipts.json'
CREATE TEMP TABLE verified (LIKE underflow_recovery.receipts INCLUDING ALL) ON COMMIT DROP;
INSERT INTO verified
SELECT * FROM jsonb_populate_recordset(NULL::underflow_recovery.receipts,(SELECT string_agg(line,' ')::jsonb FROM snapshot));
DO $$ BEGIN
  IF (SELECT count(*) FROM verified)<37 THEN RAISE EXCEPTION 'Incomplete snapshot'; END IF;
END $$;
LOCK TABLE underflow_recovery.receipts IN EXCLUSIVE MODE;
DELETE FROM underflow_recovery.receipts;
INSERT INTO underflow_recovery.receipts SELECT * FROM verified;
COMMIT;
