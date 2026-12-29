-- Additive. Apply once after contacts.sql with the schema owner.
CREATE TABLE underflow_team.policies (
 org uuid PRIMARY KEY REFERENCES underflow_team.organizations(id),
 revision integer NOT NULL DEFAULT 1,
 per_plan numeric(20,0) NOT NULL CHECK(per_plan>0),
 daily numeric(20,0) NOT NULL CHECK(daily>=per_plan),
 quorum smallint NOT NULL CHECK(quorum BETWEEN 1 AND 2)
);
CREATE TABLE underflow_team.requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 org uuid NOT NULL REFERENCES underflow_team.policies(org),
 maker text NOT NULL, revision integer NOT NULL,
 draft jsonb NOT NULL, fingerprint text NOT NULL, total numeric(20,0) NOT NULL CHECK(total>0),
 created timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires timestamptz NOT NULL DEFAULT clock_timestamp()+interval '24 hours',
 state text NOT NULL DEFAULT 'open' CHECK(state IN ('open','rejected','cancelled','released')),
 released timestamptz,
 CHECK((state='released')=(released IS NOT NULL))
);
CREATE INDEX payment_queue ON underflow_team.requests(org,created DESC);
CREATE INDEX daily_releases ON underflow_team.requests(org,released) WHERE released IS NOT NULL;
CREATE TABLE underflow_team.votes (
 request uuid REFERENCES underflow_team.requests(id),
 reviewer text NOT NULL, voted timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(request,reviewer)
);
CREATE TABLE underflow_team.journal (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 org uuid NOT NULL REFERENCES underflow_team.organizations(id),
 actor text NOT NULL, action text NOT NULL, subject text,
 created timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX journal_page ON underflow_team.journal(org,seq DESC);
-- Separate from the member notification feed. Do not leak privileged reads to viewers.
GRANT SELECT,INSERT,UPDATE(per_plan,daily,revision,quorum) ON underflow_team.policies TO underflow_team_app;
GRANT SELECT,INSERT,UPDATE(state,released) ON underflow_team.requests TO underflow_team_app;
GRANT SELECT,INSERT ON underflow_team.votes,underflow_team.journal TO underflow_team_app;
REVOKE ALL ON underflow_team.policies,underflow_team.requests,underflow_team.votes,underflow_team.journal FROM PUBLIC;

LOCK TABLE underflow_team.events IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO underflow_team.journal(org,actor,action,subject,created)
 SELECT org,actor,action,subject,created FROM underflow_team.events ORDER BY seq;
CREATE FUNCTION underflow_team.copy_event() RETURNS trigger LANGUAGE plpgsql
 SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO underflow_team.journal(org,actor,action,subject,created)
 VALUES(NEW.org,NEW.actor,NEW.action,NEW.subject,NEW.created);
 RETURN NEW;
END $$;
CREATE TRIGGER journal_event AFTER INSERT ON underflow_team.events
 FOR EACH ROW EXECUTE FUNCTION underflow_team.copy_event();

-- Membership changes invalidate outstanding requests and old reviewer votes.
CREATE FUNCTION underflow_team.invalidate_plans() RETURNS trigger LANGUAGE plpgsql
 SET search_path=pg_catalog AS $$
BEGIN
 UPDATE underflow_team.requests SET state='cancelled'
 WHERE org=OLD.org AND state='open' AND
 (maker=OLD.wallet OR id IN (SELECT request FROM underflow_team.votes WHERE reviewer=OLD.wallet));
 RETURN OLD;
END $$;
CREATE TRIGGER invalidate_member_plans AFTER DELETE OR UPDATE OF role ON underflow_team.members
 FOR EACH ROW EXECUTE FUNCTION underflow_team.invalidate_plans();
