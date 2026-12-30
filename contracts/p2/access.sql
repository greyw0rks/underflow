-- Apply as one transaction after execution.sql. No privileges for public users.
ALTER TABLE underflow_team.sessions ADD COLUMN message_hash text, ADD COLUMN contract_signature text,
 ADD CONSTRAINT complete_contract_proof CHECK ((message_hash IS NULL)=(contract_signature IS NULL));
CREATE TABLE underflow_team.domains(
 org uuid PRIMARY KEY REFERENCES underflow_team.organizations(id),
 domain text NOT NULL, proof text NOT NULL, expires timestamptz NOT NULL,
 verified timestamptz
);
CREATE UNIQUE INDEX single_verified_domain ON underflow_team.domains(domain) WHERE verified IS NOT NULL;
CREATE TABLE underflow_team.api_keys(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org uuid NOT NULL REFERENCES underflow_team.organizations(id),
 owner text NOT NULL, label text NOT NULL, digest text UNIQUE NOT NULL,
 scope text NOT NULL CHECK(scope IN ('read','propose')), expires timestamptz NOT NULL DEFAULT now()+interval '30 days',
 revoked timestamptz, last_used timestamptz, hits int NOT NULL DEFAULT 0, window_start timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX team_keys ON underflow_team.api_keys(org,expires);
CREATE TABLE underflow_team.inbox(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), key_id uuid NOT NULL REFERENCES underflow_team.api_keys(id),
 nonce text NOT NULL, payload_hash text NOT NULL, draft jsonb, revision int NOT NULL,
 created timestamptz NOT NULL DEFAULT now(), expires timestamptz NOT NULL DEFAULT now()+interval '24 hours',
 request uuid REFERENCES underflow_team.requests(id),
 UNIQUE(key_id,nonce)
);
REVOKE ALL ON underflow_team.domains,underflow_team.api_keys,underflow_team.inbox FROM PUBLIC;
GRANT SELECT,INSERT,DELETE,UPDATE(verified,expires) ON underflow_team.domains TO underflow_team_app;
GRANT SELECT,INSERT,UPDATE(revoked,last_used,hits,window_start) ON underflow_team.api_keys TO underflow_team_app;
GRANT SELECT,INSERT,UPDATE(draft,request) ON underflow_team.inbox TO underflow_team_app;
CREATE FUNCTION underflow_team.reset_owner_access() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF OLD.role='owner' THEN
  DELETE FROM underflow_team.domains WHERE org=OLD.org;
  UPDATE underflow_team.api_keys SET revoked=now() WHERE org=OLD.org AND revoked IS NULL;
  UPDATE underflow_team.inbox SET draft=NULL WHERE key_id IN(SELECT id FROM underflow_team.api_keys WHERE org=OLD.org) AND draft IS NOT NULL;
 END IF;
 RETURN OLD;
END $$;
CREATE TRIGGER reset_owner_access AFTER UPDATE OF role OR DELETE ON underflow_team.members
 FOR EACH ROW EXECUTE FUNCTION underflow_team.reset_owner_access();
