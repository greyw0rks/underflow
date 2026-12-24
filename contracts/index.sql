-- Run as the database owner. Give the pipeline a separate writer role.
CREATE SCHEMA IF NOT EXISTS underflow_private;
REVOKE ALL ON SCHEMA underflow_private FROM PUBLIC;
CREATE TABLE IF NOT EXISTS underflow_private.sepolia_transfers (
  id text PRIMARY KEY, block_number bigint NOT NULL, block_hash text NOT NULL,
  transaction_hash text NOT NULL, log_index bigint NOT NULL,
  token_address text NOT NULL, from_address text NOT NULL, to_address text NOT NULL,
  amount_handle text NOT NULL, zama_amount text, zama_delegator text, zama_error text,
  UNIQUE(block_hash, transaction_hash, log_index)
);
CREATE INDEX IF NOT EXISTS sepolia_tx ON underflow_private.sepolia_transfers(transaction_hash,block_hash);
CREATE TABLE IF NOT EXISTS underflow_private.bsc_testnet_transfers
  (LIKE underflow_private.sepolia_transfers INCLUDING ALL);
REVOKE ALL ON ALL TABLES IN SCHEMA underflow_private FROM PUBLIC;
-- Give the web role USAGE on the schema and SELECT on this view only.
CREATE OR REPLACE VIEW underflow_private.receipts AS
  SELECT transaction_hash,block_hash,log_index,token_address,from_address,to_address,amount_handle
  FROM underflow_private.sepolia_transfers;

CREATE OR REPLACE VIEW underflow_private.bsc_receipts AS
  SELECT transaction_hash,block_hash,log_index,token_address,from_address,to_address,amount_handle,block_number
  FROM underflow_private.bsc_testnet_transfers;
