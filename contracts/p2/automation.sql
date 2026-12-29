-- After governance.sql. One scheduled run per UTC period. No wallet credentials.
CREATE TABLE underflow_team.cycles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 org uuid NOT NULL REFERENCES underflow_team.policies(org), maker text NOT NULL,
 revision integer NOT NULL, draft jsonb NOT NULL, total numeric(20,0) NOT NULL CHECK(total>0),
 starts timestamptz NOT NULL, days int NOT NULL CHECK(days IN(7,14,30)),
 remaining int NOT NULL CHECK(remaining BETWEEN 0 AND 12), stopped boolean NOT NULL DEFAULT false
);
CREATE INDEX cycles_due ON underflow_team.cycles(starts) WHERE NOT stopped AND remaining>0;
ALTER TABLE underflow_team.requests ADD COLUMN cycle uuid REFERENCES underflow_team.cycles(id);
CREATE UNIQUE INDEX one_request_per_cycle_start ON underflow_team.requests(cycle,((draft->>'start'))) WHERE cycle IS NOT NULL;
CREATE TABLE underflow_team.deliveries (
 event bigint PRIMARY KEY REFERENCES underflow_team.journal(seq), attempts int NOT NULL DEFAULT 0,
 retry_at timestamptz NOT NULL DEFAULT now(), delivered timestamptz
);
GRANT SELECT,INSERT,UPDATE(starts,remaining,stopped) ON underflow_team.cycles TO underflow_team_app;
GRANT SELECT,INSERT,UPDATE(attempts,retry_at,delivered) ON underflow_team.deliveries TO underflow_team_app;
REVOKE ALL ON underflow_team.cycles,underflow_team.deliveries FROM PUBLIC;
CREATE FUNCTION underflow_team.stop_cycles() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 UPDATE underflow_team.cycles SET stopped=true WHERE org=OLD.org AND maker=OLD.wallet AND NOT stopped;
 RETURN OLD;
END $$;
CREATE TRIGGER stop_cycles AFTER DELETE OR UPDATE OF role ON underflow_team.members
 FOR EACH ROW EXECUTE FUNCTION underflow_team.stop_cycles();
