CREATE TABLE underflow_team.subscriptions (
 org uuid NOT NULL, wallet text NOT NULL, email text NOT NULL,
 code_hash text, expires timestamptz, verified_at timestamptz, last_sent timestamptz,
 PRIMARY KEY(org,wallet),
 FOREIGN KEY(org,wallet) REFERENCES underflow_team.members(org,wallet) ON DELETE CASCADE
);
CREATE TABLE underflow_team.mail_limits (
 address_hash text NOT NULL, wallet text NOT NULL, requested timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mail_recent ON underflow_team.mail_limits(requested);
GRANT SELECT,INSERT,UPDATE,DELETE ON underflow_team.subscriptions TO underflow_team_app;
GRANT SELECT,INSERT,DELETE ON underflow_team.mail_limits TO underflow_team_app;
