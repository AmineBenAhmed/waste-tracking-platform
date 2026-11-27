CREATE OR REPLACE FUNCTION wtp_is_system()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.system', true), '') = 'on';
$$;

CREATE OR REPLACE FUNCTION wtp_is_outbox()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.outbox', true), '') = 'on';
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'wtp_app') THEN
    CREATE ROLE wtp_app NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;

DO $$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO wtp_app', current_database());
END
$$;

GRANT USAGE ON SCHEMA public TO wtp_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wtp_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wtp_app;

GRANT EXECUTE ON FUNCTION wtp_current_user_id() TO wtp_app;
GRANT EXECUTE ON FUNCTION wtp_is_maintenance() TO wtp_app;
GRANT EXECUTE ON FUNCTION wtp_is_system() TO wtp_app;
GRANT EXECUTE ON FUNCTION wtp_is_outbox() TO wtp_app;
GRANT EXECUTE ON FUNCTION wtp_has_national_access() TO wtp_app;
GRANT EXECUTE ON FUNCTION wtp_can_access_organization(text) TO wtp_app;
GRANT EXECUTE ON FUNCTION wtp_can_access_manifest(text) TO wtp_app;
GRANT EXECUTE ON FUNCTION wtp_can_access_collection_plan(text) TO wtp_app;
GRANT EXECUTE ON FUNCTION wtp_can_access_transport_assignment(text) TO wtp_app;
GRANT EXECUTE ON FUNCTION wtp_can_access_incident(text) TO wtp_app;
GRANT EXECUTE ON FUNCTION wtp_can_access_inspection_report(text) TO wtp_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wtp_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO wtp_app;

CREATE POLICY "manifest_event_system_access" ON "ManifestEvent"
  FOR ALL USING (wtp_is_system()) WITH CHECK (wtp_is_system());
CREATE POLICY "collection_event_system_access" ON "CollectionEvent"
  FOR ALL USING (wtp_is_system()) WITH CHECK (wtp_is_system());
CREATE POLICY "transport_event_system_access" ON "TransportEvent"
  FOR ALL USING (wtp_is_system()) WITH CHECK (wtp_is_system());
CREATE POLICY "incident_event_system_access" ON "IncidentEvent"
  FOR ALL USING (wtp_is_system()) WITH CHECK (wtp_is_system());
CREATE POLICY "inspection_event_system_access" ON "InspectionEvent"
  FOR ALL USING (wtp_is_system()) WITH CHECK (wtp_is_system());
CREATE POLICY "audit_log_system_access" ON "AuditLog"
  FOR ALL USING (wtp_is_system()) WITH CHECK (wtp_is_system());
CREATE POLICY "outbox_event_system_access" ON "OutboxEvent"
  FOR ALL USING (wtp_is_system() OR wtp_is_outbox()) WITH CHECK (wtp_is_system() OR wtp_is_outbox());

ALTER TABLE "ManifestEvent" FORCE ROW LEVEL SECURITY;
ALTER TABLE "CollectionEvent" FORCE ROW LEVEL SECURITY;
ALTER TABLE "TransportEvent" FORCE ROW LEVEL SECURITY;
ALTER TABLE "IncidentEvent" FORCE ROW LEVEL SECURITY;
ALTER TABLE "InspectionEvent" FORCE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog" FORCE ROW LEVEL SECURITY;
ALTER TABLE "OutboxEvent" FORCE ROW LEVEL SECURITY;
