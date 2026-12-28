-- Additive migration, run as the owner. The application login is separate
-- from the index reader. Set its password via the deployment secret manager.
CREATE ROLE underflow_team_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
CREATE SCHEMA underflow_team;
REVOKE ALL ON SCHEMA underflow_team FROM PUBLIC;
GRANT USAGE ON SCHEMA underflow_team TO underflow_team_app;
CREATE TABLE underflow_team.challenges (
 token text PRIMARY KEY, wallet text NOT NULL, message text NOT NULL, expires timestamptz NOT NULL
);
CREATE INDEX challenge_expiry ON underflow_team.challenges(expires);
CREATE TABLE underflow_team.sessions (
 token text PRIMARY KEY, wallet text NOT NULL, expires timestamptz NOT NULL
);
CREATE INDEX session_expiry ON underflow_team.sessions(expires);
CREATE TABLE underflow_team.organizations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK (length(name) BETWEEN 2 AND 60),
 created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE underflow_team.members (
 org uuid REFERENCES underflow_team.organizations(id), wallet text NOT NULL,
 role text NOT NULL CHECK(role IN ('owner','admin','editor','viewer')),
 joined timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(org,wallet)
);
CREATE UNIQUE INDEX one_owner ON underflow_team.members(org) WHERE role='owner';
CREATE INDEX member_wallet ON underflow_team.members(wallet);
CREATE TABLE underflow_team.invites (
 org uuid REFERENCES underflow_team.organizations(id), wallet text NOT NULL,
 role text NOT NULL CHECK(role IN ('admin','editor','viewer')), inviter text NOT NULL,
 expires timestamptz NOT NULL DEFAULT now()+interval '7 days', PRIMARY KEY(org,wallet)
);
CREATE INDEX invite_wallet ON underflow_team.invites(wallet);
CREATE TABLE underflow_team.streams (
 org uuid REFERENCES underflow_team.organizations(id), stream text NOT NULL,
 sender text NOT NULL, created timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(org,stream)
);
CREATE TABLE underflow_team.events (
 org uuid REFERENCES underflow_team.organizations(id), actor text NOT NULL, action text NOT NULL,
 subject text, created timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX event_history ON underflow_team.events(org,created DESC);
REVOKE ALL ON ALL TABLES IN SCHEMA underflow_team FROM PUBLIC;
GRANT SELECT, INSERT, DELETE ON underflow_team.challenges, underflow_team.sessions,
 underflow_team.invites, underflow_team.streams TO underflow_team_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON underflow_team.members TO underflow_team_app;
GRANT SELECT, INSERT, UPDATE(name) ON underflow_team.organizations TO underflow_team_app;
GRANT SELECT, INSERT ON underflow_team.events TO underflow_team_app;
