-- Phase 9 hardening: session-aware RLS foundation and append-only event triggers.
-- The current application role is the database owner, so RLS policies are advisory
-- until a non-owner application role is introduced. Triggers are active immediately.

CREATE OR REPLACE FUNCTION wtp_current_user_id()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '');
$$;

CREATE OR REPLACE FUNCTION wtp_is_maintenance()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(current_setting('app.maintenance', true), '') = 'on';
$$;

CREATE OR REPLACE FUNCTION wtp_has_national_access()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM "GovernmentRoleAssignment" assignment
    WHERE assignment."userId" = wtp_current_user_id()
      AND assignment."nationalAccess" = true
  );
$$;

CREATE OR REPLACE FUNCTION wtp_can_access_organization(target_organization_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT wtp_is_maintenance()
    OR wtp_has_national_access()
    OR (
      target_organization_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM "OrganizationMember" membership
        WHERE membership."organizationId" = target_organization_id
          AND membership."userId" = wtp_current_user_id()
          AND membership."status" = 'ACTIVE'::"MemberStatus"
      )
    );
$$;

CREATE OR REPLACE FUNCTION wtp_can_access_manifest(target_manifest_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT wtp_is_maintenance()
    OR wtp_has_national_access()
    OR EXISTS (
      SELECT 1
      FROM "Manifest" manifest
      WHERE manifest."id" = target_manifest_id
        AND (
          wtp_can_access_organization(manifest."producerOrganizationId")
          OR wtp_can_access_organization(manifest."transporterOrganizationId")
          OR EXISTS (
            SELECT 1
            FROM "TreatmentFacility" facility
            WHERE facility."id" = manifest."destinationFacilityId"
              AND wtp_can_access_organization(facility."organizationId")
          )
        )
    );
$$;

CREATE OR REPLACE FUNCTION wtp_can_access_collection_plan(target_plan_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT wtp_is_maintenance()
    OR wtp_has_national_access()
    OR EXISTS (
      SELECT 1
      FROM "CollectionPlan" plan
      WHERE plan."id" = target_plan_id
        AND (
          wtp_can_access_organization(plan."organizationId")
          OR wtp_can_access_manifest(plan."manifestId")
        )
    );
$$;

CREATE OR REPLACE FUNCTION wtp_can_access_transport_assignment(target_assignment_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT wtp_is_maintenance()
    OR wtp_has_national_access()
    OR EXISTS (
      SELECT 1
      FROM "TransportAssignment" assignment
      WHERE assignment."id" = target_assignment_id
        AND (
          wtp_can_access_organization(assignment."transporterOrganizationId")
          OR wtp_can_access_manifest(assignment."manifestId")
        )
    );
$$;

CREATE OR REPLACE FUNCTION wtp_can_access_incident(target_incident_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT wtp_is_maintenance()
    OR wtp_has_national_access()
    OR EXISTS (
      SELECT 1
      FROM "Incident" incident
      WHERE incident."id" = target_incident_id
        AND (
          wtp_can_access_organization(incident."organizationId")
          OR wtp_can_access_manifest(incident."manifestId")
          OR wtp_can_access_transport_assignment(incident."transportAssignmentId")
          OR incident."reportedById" = wtp_current_user_id()
        )
    );
$$;

CREATE OR REPLACE FUNCTION wtp_can_access_inspection_report(target_report_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT wtp_is_maintenance()
    OR wtp_has_national_access()
    OR EXISTS (
      SELECT 1
      FROM "InspectionReport" report
      WHERE report."id" = target_report_id
        AND (
          wtp_can_access_organization(report."organizationId")
          OR wtp_can_access_manifest(report."manifestId")
          OR report."inspectorId" = wtp_current_user_id()
          OR EXISTS (
            SELECT 1
            FROM "TreatmentFacility" facility
            WHERE facility."id" = report."facilityId"
              AND wtp_can_access_organization(facility."organizationId")
          )
        )
    );
$$;

ALTER TABLE "ManifestEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CollectionEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TransportEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "IncidentEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InspectionEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OutboxEvent" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "manifest_event_access" ON "ManifestEvent";
CREATE POLICY "manifest_event_access" ON "ManifestEvent"
  FOR ALL
  USING (
    wtp_is_maintenance()
    OR wtp_has_national_access()
    OR "actorId" = wtp_current_user_id()
    OR wtp_can_access_organization("organizationId")
    OR wtp_can_access_manifest("manifestId")
  )
  WITH CHECK (
    wtp_is_maintenance()
    OR wtp_has_national_access()
    OR "actorId" = wtp_current_user_id()
    OR wtp_can_access_organization("organizationId")
    OR wtp_can_access_manifest("manifestId")
  );

DROP POLICY IF EXISTS "collection_event_access" ON "CollectionEvent";
CREATE POLICY "collection_event_access" ON "CollectionEvent"
  FOR ALL
  USING (
    wtp_is_maintenance()
    OR wtp_has_national_access()
    OR "actorId" = wtp_current_user_id()
    OR wtp_can_access_collection_plan("collectionPlanId")
  )
  WITH CHECK (
    wtp_is_maintenance()
    OR wtp_has_national_access()
    OR "actorId" = wtp_current_user_id()
    OR wtp_can_access_collection_plan("collectionPlanId")
  );

DROP POLICY IF EXISTS "transport_event_access" ON "TransportEvent";
CREATE POLICY "transport_event_access" ON "TransportEvent"
  FOR ALL
  USING (
    wtp_is_maintenance()
    OR wtp_has_national_access()
    OR "actorId" = wtp_current_user_id()
    OR wtp_can_access_transport_assignment("transportAssignmentId")
  )
  WITH CHECK (
    wtp_is_maintenance()
    OR wtp_has_national_access()
    OR "actorId" = wtp_current_user_id()
    OR wtp_can_access_transport_assignment("transportAssignmentId")
  );

DROP POLICY IF EXISTS "incident_event_access" ON "IncidentEvent";
CREATE POLICY "incident_event_access" ON "IncidentEvent"
  FOR ALL
  USING (
    wtp_is_maintenance()
    OR wtp_has_national_access()
    OR "actorId" = wtp_current_user_id()
    OR wtp_can_access_incident("incidentId")
  )
  WITH CHECK (
    wtp_is_maintenance()
    OR wtp_has_national_access()
    OR "actorId" = wtp_current_user_id()
    OR wtp_can_access_incident("incidentId")
  );

DROP POLICY IF EXISTS "inspection_event_access" ON "InspectionEvent";
CREATE POLICY "inspection_event_access" ON "InspectionEvent"
  FOR ALL
  USING (
    wtp_is_maintenance()
    OR wtp_has_national_access()
    OR "actorId" = wtp_current_user_id()
    OR wtp_can_access_organization("organizationId")
    OR wtp_can_access_inspection_report("reportId")
  )
  WITH CHECK (
    wtp_is_maintenance()
    OR wtp_has_national_access()
    OR "actorId" = wtp_current_user_id()
    OR wtp_can_access_organization("organizationId")
    OR wtp_can_access_inspection_report("reportId")
  );

DROP POLICY IF EXISTS "audit_log_access" ON "AuditLog";
CREATE POLICY "audit_log_access" ON "AuditLog"
  FOR ALL
  USING (
    wtp_is_maintenance()
    OR wtp_has_national_access()
    OR "actorId" = wtp_current_user_id()
    OR wtp_can_access_organization("organizationId")
  )
  WITH CHECK (
    wtp_is_maintenance()
    OR wtp_has_national_access()
    OR "actorId" = wtp_current_user_id()
    OR wtp_can_access_organization("organizationId")
  );

DROP POLICY IF EXISTS "outbox_event_access" ON "OutboxEvent";
CREATE POLICY "outbox_event_access" ON "OutboxEvent"
  FOR ALL
  USING (wtp_is_maintenance() OR wtp_has_national_access())
  WITH CHECK (wtp_is_maintenance() OR wtp_has_national_access());

CREATE OR REPLACE FUNCTION wtp_reject_immutable_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF wtp_is_maintenance() THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  RAISE EXCEPTION 'append-only table %.% cannot be modified', TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = 'check_violation';
END;
$$;

DROP TRIGGER IF EXISTS manifest_event_immutable ON "ManifestEvent";
CREATE TRIGGER manifest_event_immutable
  BEFORE UPDATE OR DELETE ON "ManifestEvent"
  FOR EACH ROW EXECUTE FUNCTION wtp_reject_immutable_mutation();

DROP TRIGGER IF EXISTS collection_event_immutable ON "CollectionEvent";
CREATE TRIGGER collection_event_immutable
  BEFORE UPDATE OR DELETE ON "CollectionEvent"
  FOR EACH ROW EXECUTE FUNCTION wtp_reject_immutable_mutation();

DROP TRIGGER IF EXISTS transport_event_immutable ON "TransportEvent";
CREATE TRIGGER transport_event_immutable
  BEFORE UPDATE OR DELETE ON "TransportEvent"
  FOR EACH ROW EXECUTE FUNCTION wtp_reject_immutable_mutation();

DROP TRIGGER IF EXISTS incident_event_immutable ON "IncidentEvent";
CREATE TRIGGER incident_event_immutable
  BEFORE UPDATE OR DELETE ON "IncidentEvent"
  FOR EACH ROW EXECUTE FUNCTION wtp_reject_immutable_mutation();

DROP TRIGGER IF EXISTS inspection_event_immutable ON "InspectionEvent";
CREATE TRIGGER inspection_event_immutable
  BEFORE UPDATE OR DELETE ON "InspectionEvent"
  FOR EACH ROW EXECUTE FUNCTION wtp_reject_immutable_mutation();

DROP TRIGGER IF EXISTS audit_log_immutable ON "AuditLog";
CREATE TRIGGER audit_log_immutable
  BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION wtp_reject_immutable_mutation();

DROP TRIGGER IF EXISTS outbox_event_immutable ON "OutboxEvent";
CREATE TRIGGER outbox_event_immutable
  BEFORE UPDATE OR DELETE ON "OutboxEvent"
  FOR EACH ROW EXECUTE FUNCTION wtp_reject_immutable_mutation();
