-- =============================================================================
-- KALI3977 PostgreSQL Row Level Security (RLS) & Least-Privilege Role Migration
-- =============================================================================
-- SAFE & REVERSIBLE:
-- Run this script with a Cloud SQL admin user (e.g., postgres / ai_studio_admin)
-- when configuring a dedicated non-owner runtime role (kali3977_app) for
-- Cloud Run production deployments.
--
-- Application queries running inside a transaction set:
--   SET LOCAL app.current_user_id = '<int>';
--   SET LOCAL app.current_user_role = '<owner|event_admin|moderator|player|guest>';
-- =============================================================================

BEGIN;

-- 1. Create dedicated non-owner runtime role (replace placeholder password via Secret Manager)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kali3977_app') THEN
    CREATE ROLE kali3977_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO kali3977_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO kali3977_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kali3977_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kali3977_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO kali3977_app;

-- 2. Helper functions for session-scoped claims
CREATE OR REPLACE FUNCTION app_current_user_id() RETURNS integer LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.current_user_id', true), '')::integer;
$$;

CREATE OR REPLACE FUNCTION app_is_privileged() RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT COALESCE(current_setting('app.current_user_role', true), '') IN ('owner', 'event_admin', 'moderator', 'system');
$$;

-- 3. Enable & Force RLS on highest-sensitivity user/session/competition tables
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_sessions_isolation ON user_sessions;
CREATE POLICY user_sessions_isolation ON user_sessions
  USING (user_id = app_current_user_id() OR app_is_privileged())
  WITH CHECK (user_id = app_current_user_id() OR app_is_privileged());

ALTER TABLE login_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE login_history FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS login_history_isolation ON login_history;
CREATE POLICY login_history_isolation ON login_history
  USING (user_id = app_current_user_id() OR app_is_privileged())
  WITH CHECK (user_id = app_current_user_id() OR app_is_privileged());

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notifications_isolation ON notifications;
CREATE POLICY notifications_isolation ON notifications
  USING (user_id = app_current_user_id() OR app_is_privileged())
  WITH CHECK (user_id = app_current_user_id() OR app_is_privileged());

ALTER TABLE competition_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE competition_registrations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS comp_regs_isolation ON competition_registrations;
CREATE POLICY comp_regs_isolation ON competition_registrations
  USING (user_id = app_current_user_id() OR app_is_privileged())
  WITH CHECK (user_id = app_current_user_id() OR app_is_privileged());

ALTER TABLE participant_challenge_instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE participant_challenge_instances FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS participant_instances_isolation ON participant_challenge_instances;
CREATE POLICY participant_instances_isolation ON participant_challenge_instances
  USING (user_id = app_current_user_id() OR app_is_privileged())
  WITH CHECK (user_id = app_current_user_id() OR app_is_privileged());

ALTER TABLE competition_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE competition_incidents FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS comp_incidents_isolation ON competition_incidents;
CREATE POLICY comp_incidents_isolation ON competition_incidents
  USING (reporter_user_id = app_current_user_id() OR app_is_privileged())
  WITH CHECK (reporter_user_id = app_current_user_id() OR app_is_privileged());

ALTER TABLE ws_auth_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE ws_auth_tickets FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ws_tickets_isolation ON ws_auth_tickets;
CREATE POLICY ws_tickets_isolation ON ws_auth_tickets
  USING (user_id = app_current_user_id() OR app_is_privileged())
  WITH CHECK (user_id = app_current_user_id() OR app_is_privileged());

COMMIT;

-- =============================================================================
-- ROLLBACK SCRIPT (if needed):
-- ALTER TABLE user_sessions DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE login_history DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE notifications DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE competition_registrations DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE participant_challenge_instances DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE competition_incidents DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE ws_auth_tickets DISABLE ROW LEVEL SECURITY;
-- =============================================================================
