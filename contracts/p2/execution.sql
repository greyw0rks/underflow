-- Apply in a single transaction after automation.sql.
CREATE TABLE underflow_team.executions (
 request uuid PRIMARY KEY REFERENCES underflow_team.requests(id),
 tx text NOT NULL CHECK(tx ~ '^0x[0-9a-f]{64}$'),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','opened','mismatch','reverted')),
 streams text[] NOT NULL DEFAULT '{}',
 checked timestamptz, submitted timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_verified_receipt ON underflow_team.executions(tx) WHERE status='opened';
CREATE INDEX pending_checks ON underflow_team.executions(checked NULLS FIRST) WHERE status='pending';
CREATE TABLE underflow_team.worker_runs (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 trigger_type text NOT NULL CHECK(trigger_type IN ('schedule','workflow_dispatch')),
 finished timestamptz NOT NULL DEFAULT clock_timestamp(),
 created integer NOT NULL, missed integer NOT NULL, verified integer NOT NULL
);
CREATE TABLE underflow_team.grant_links (
 org uuid REFERENCES underflow_team.organizations(id),
 award numeric(76,0) PRIMARY KEY CHECK(award>0),
 sponsor text NOT NULL, label text NOT NULL CHECK(length(label) BETWEEN 1 AND 60),
 created timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON underflow_team.executions,underflow_team.worker_runs,underflow_team.grant_links FROM PUBLIC;
GRANT SELECT,INSERT ON underflow_team.worker_runs,underflow_team.grant_links TO underflow_team_app;
GRANT SELECT,INSERT,UPDATE(tx,status,streams,checked,submitted) ON underflow_team.executions TO underflow_team_app;
ALTER TABLE underflow_team.policies ADD COLUMN treasury boolean NOT NULL DEFAULT false,
 ADD CONSTRAINT treasury_quorum CHECK(NOT treasury OR quorum=2);
ALTER TABLE underflow_team.requests ADD COLUMN signers text[],
 ADD CONSTRAINT treasury_pair CHECK(signers IS NULL OR (state='released' AND cardinality(signers)=2 AND signers[1]<>signers[2]));
GRANT UPDATE(treasury) ON underflow_team.policies TO underflow_team_app;
GRANT UPDATE(signers) ON underflow_team.requests TO underflow_team_app;
