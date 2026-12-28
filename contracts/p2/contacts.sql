CREATE TABLE underflow_team.contacts (
 org uuid REFERENCES underflow_team.organizations(id), wallet text NOT NULL,
 label text NOT NULL CHECK(length(label) BETWEEN 2 AND 60), PRIMARY KEY(org,wallet)
);
CREATE UNIQUE INDEX contact_label ON underflow_team.contacts(org,lower(label));
GRANT SELECT,INSERT,DELETE,UPDATE(label) ON underflow_team.contacts TO underflow_team_app;
ALTER TABLE underflow_team.events ADD COLUMN seq bigint GENERATED ALWAYS AS IDENTITY;
CREATE INDEX inbox_order ON underflow_team.events(org,seq DESC);
ALTER TABLE underflow_team.members ADD COLUMN seen bigint NOT NULL DEFAULT 0;
