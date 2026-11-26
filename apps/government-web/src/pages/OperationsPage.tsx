import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Card, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@wtp/ui';
import {
  assignCollection,
  createCollectionPlan,
  createGpsLocation,
  createIncident,
  executeCollectionAction,
  executeIncidentAction,
  executeTransportAction,
  fetchCollectionPlans,
  fetchDrivers,
  fetchEstablishments,
  fetchGpsLocations,
  fetchIncidents,
  fetchManifests,
  fetchMe,
  fetchTransportAssignments,
  fetchVehicles,
} from '../lib/api';

function operationKey(prefix: string, scope: string, keys: Map<string, string>): string {
  const id = `${prefix}:${scope}`;
  const existing = keys.get(id);
  if (existing) return existing;
  const key = `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  keys.set(id, key);
  return key;
}

export function OperationsPage({ section = 'collections' }: { section?: 'collections' | 'transport' }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const keys = useRef(new Map<string, string>());
  const [planForm, setPlanForm] = useState({ establishmentId: '', manifestId: '', scheduledAt: '', location: '' });
  const [assignForm, setAssignForm] = useState({ transporterOrganizationId: '', driverId: '', vehicleId: '' });
  const [incidentForm, setIncidentForm] = useState({ manifestId: '', type: 'SPILL', severity: 'HIGH', description: '' });
  const [gpsForm, setGpsForm] = useState({ assignmentId: '', driverId: '', latitude: '', longitude: '' });

  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe });
  const permissions = me.data?.permissions ?? [];
  const canReadCollections = permissions.includes('collection:read');
  const canManageCollections = permissions.includes('collection:manage');
  const canReadTransport = permissions.includes('transport:read');
  const canManageTransport = permissions.includes('transport:manage');
  const canReadDrivers = permissions.includes('driver:read');
  const canReadManifests = permissions.includes('manifest:read');
  const canReadIncidents = permissions.includes('incident:read');
  const canManageIncidents = permissions.includes('incident:manage');
  const showCollections = section === 'collections';
  const showTransport = section === 'transport';

  const plans = useQuery({
    queryKey: ['collection-plans'],
    queryFn: () => fetchCollectionPlans({ pageSize: 100 }),
    enabled: showCollections && canReadCollections,
  });
  const manifests = useQuery({
    queryKey: ['manifests'],
    queryFn: () => fetchManifests({ pageSize: 100 }),
    enabled: showCollections && canReadManifests,
  });
  const transport = useQuery({
    queryKey: ['transport-assignments'],
    queryFn: () => fetchTransportAssignments({ pageSize: 100 }),
    enabled: showTransport && canReadTransport,
  });
  const incidents = useQuery({
    queryKey: ['incidents'],
    queryFn: () => fetchIncidents({ pageSize: 100 }),
    enabled: showTransport && canReadIncidents,
  });
  const gps = useQuery({
    queryKey: ['gps-locations'],
    queryFn: () => fetchGpsLocations({ pageSize: 100 }),
    enabled: showTransport && canManageTransport,
  });
  const drivers = useQuery({
    queryKey: ['drivers'],
    queryFn: () => fetchDrivers({ pageSize: 100 }),
    enabled: showTransport && canReadDrivers,
  });
  const vehicles = useQuery({
    queryKey: ['vehicles'],
    queryFn: () => fetchVehicles({ pageSize: 100 }),
    enabled: showTransport && canReadTransport,
  });

  const organizationId = me.data?.activeOrganizationId;
  const establishments = useQuery({
    queryKey: ['establishments', organizationId],
    queryFn: () => fetchEstablishments(organizationId ?? ''),
    enabled: showCollections && Boolean(organizationId) && canManageCollections,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries();
  };

  const planMutation = useMutation({
    mutationFn: () =>
      createCollectionPlan({
        establishmentId: planForm.establishmentId,
        manifestId: planForm.manifestId || undefined,
        scheduledAt: new Date(planForm.scheduledAt).toISOString(),
        location: planForm.location,
      }, operationKey('plan', JSON.stringify(planForm), keys.current)),
    onSuccess: invalidate,
  });
  const planActionMutation = useMutation({
    mutationFn: ({ id, action, version }: { id: string; action: string; version: number }) =>
      executeCollectionAction(id, action, { version, metadata: action === 'cancel' ? { reason: 'Annulation demandée via l’interface' } : {} }, operationKey(`collection-${action}`, id, keys.current)),
    onSuccess: invalidate,
  });
  const assignMutation = useMutation({
    mutationFn: ({ id, scheduledAt }: { id: string; scheduledAt: string }) =>
      assignCollection(
        id,
        {
          transporterOrganizationId: assignForm.transporterOrganizationId,
          driverId: assignForm.driverId || undefined,
          vehicleId: assignForm.vehicleId || undefined,
          scheduledAt,
        },
        operationKey('assign', id, keys.current),
      ),
    onSuccess: invalidate,
  });
  const transportMutation = useMutation({
    mutationFn: ({ id, action, version }: { id: string; action: string; version: number }) =>
      executeTransportAction(id, action, { version, metadata: action === 'cancel' ? { reason: 'Annulation demandée via l’interface' } : {} }, operationKey(`transport-${action}`, id, keys.current)),
    onSuccess: invalidate,
  });
  const gpsMutation = useMutation({
    mutationFn: () =>
      createGpsLocation({
        transportAssignmentId: gpsForm.assignmentId,
        driverId: gpsForm.driverId,
        latitude: Number(gpsForm.latitude),
        longitude: Number(gpsForm.longitude),
        recordedAt: new Date().toISOString(),
      }, operationKey('gps', `${gpsForm.assignmentId}:${gpsForm.driverId}:${gpsForm.latitude}:${gpsForm.longitude}`, keys.current)),
    onSuccess: invalidate,
  });
  const incidentMutation = useMutation({
    mutationFn: () =>
      createIncident(
        {
          manifestId: incidentForm.manifestId,
          type: incidentForm.type,
          severity: incidentForm.severity,
          description: incidentForm.description,
          occurredAt: new Date().toISOString(),
        },
        operationKey('incident', JSON.stringify(incidentForm), keys.current),
      ),
    onSuccess: invalidate,
  });
  const incidentActionMutation = useMutation({
    mutationFn: ({ id, action, version }: { id: string; action: string; version: number }) =>
      executeIncidentAction(id, action, { version, metadata: { notes: 'Suivi opérationnel' } }, operationKey(`incident-${action}`, id, keys.current)),
    onSuccess: invalidate,
  });

  const loading = me.isLoading || manifests.isLoading || plans.isLoading || transport.isLoading || incidents.isLoading || gps.isLoading || drivers.isLoading || vehicles.isLoading;
  const error = me.error || manifests.error || plans.error || transport.error || incidents.error || gps.error || drivers.error || vehicles.error;

  return (
    <>
      <PageHeader
        title={section === 'transport' ? t('transport') : t('collections')}
        description={t('operationsDescription')}
      />

      {showCollections && canManageCollections && (
        <>
          <Card>
            <h2 className="text-base font-semibold">{t('operationsNewPlan')}</h2>
            <div className="mt-3 grid gap-3 md:grid-cols-5">
              <select
                aria-label={t('operationsEstablishment')}
                className="rounded border p-2"
                value={planForm.establishmentId}
                onChange={(event) => setPlanForm({ ...planForm, establishmentId: event.target.value })}
              >
                <option value="">{t('operationsEstablishment')}</option>
                {(establishments.data?.items ?? []).map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
              <select
                aria-label={t('operationsManifestId')}
                className="rounded border p-2"
                value={planForm.manifestId}
                onChange={(event) => setPlanForm({ ...planForm, manifestId: event.target.value })}
              >
                <option value="">{t('operationsManifestId')}</option>
                {(manifests.data?.items ?? []).map((item) => (
                  <option key={item.id} value={item.id}>{item.reference}</option>
                ))}
              </select>
              <input
                aria-label={t('operationsScheduledAt')}
                className="rounded border p-2"
                type="datetime-local"
                value={planForm.scheduledAt}
                onChange={(event) => setPlanForm({ ...planForm, scheduledAt: event.target.value })}
              />
              <input
                aria-label={t('operationsLocation')}
                className="rounded border p-2"
                value={planForm.location}
                onChange={(event) => setPlanForm({ ...planForm, location: event.target.value })}
              />
              <Button
                onClick={() => planMutation.mutate()}
                disabled={!planForm.establishmentId || !planForm.scheduledAt || !planForm.location}
              >
                {t('operationsCreatePlan')}
              </Button>
            </div>
          </Card>
          <Card>
            <h2 className="text-base font-semibold">{t('operationsAssignCollection')}</h2>
            <div className="mt-3 grid gap-3 md:grid-cols-5">
              <input
                aria-label={t('operationsTransporterOrg')}
                className="rounded border p-2"
                value={assignForm.transporterOrganizationId}
                onChange={(event) => setAssignForm({ ...assignForm, transporterOrganizationId: event.target.value })}
              />
              <input
                aria-label={t('operationsDriverId')}
                className="rounded border p-2"
                value={assignForm.driverId}
                onChange={(event) => setAssignForm({ ...assignForm, driverId: event.target.value })}
              />
              <input
                aria-label={t('operationsVehicleId')}
                className="rounded border p-2"
                value={assignForm.vehicleId}
                onChange={(event) => setAssignForm({ ...assignForm, vehicleId: event.target.value })}
              />
              <select
                aria-label={t('operationsPlan')}
                className="rounded border p-2"
                id="collection-plan-assignment"
                defaultValue=""
              >
                <option value="">{t('operationsPlan')}</option>
                {(plans.data?.items ?? []).map((item) => (
                  <option key={item.id} value={item.id}>{item.location}</option>
                ))}
              </select>
              <Button
                onClick={() => {
                  const select = document.getElementById('collection-plan-assignment') as HTMLSelectElement | null;
                  const planId = select?.value;
                  const plan = plans.data?.items.find((item) => item.id === planId);
                  if (plan && assignForm.transporterOrganizationId) {
                    assignMutation.mutate({ id: plan.id, scheduledAt: plan.scheduledAt });
                  }
                }}
                disabled={!assignForm.transporterOrganizationId}
              >
                {t('operationsAssign')}
              </Button>
            </div>
          </Card>
        </>
      )}

      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={t('operationsError')} /> : null}

      {showCollections && canReadCollections && (
        <Card>
          <h2 className="text-base font-semibold">{t('operationsPlans')}</h2>
          {(plans.data?.items ?? []).length === 0 ? (
            <EmptyState message={t('operationsNoPlans')} />
          ) : (
            <ul className="mt-3 space-y-2">
              {plans.data?.items.map((plan) => (
                <li key={plan.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-3">
                  <div>
                    <p className="font-medium">{plan.location}</p>
                    <p className="text-xs text-slate-500">{new Date(plan.scheduledAt).toLocaleString()} · v{plan.version}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={plan.status} />
                    {canManageCollections && plan.status === 'ASSIGNED' ? (
                      <Button onClick={() => planActionMutation.mutate({ id: plan.id, action: 'start', version: plan.version })}>{t('operationsStart')}</Button>
                    ) : null}
                    {canManageCollections && plan.status === 'IN_PROGRESS' ? (
                      <Button onClick={() => planActionMutation.mutate({ id: plan.id, action: 'complete', version: plan.version })}>{t('operationsComplete')}</Button>
                    ) : null}
                    {canManageCollections && !['COMPLETED', 'CANCELLED'].includes(plan.status) ? (
                      <Button onClick={() => planActionMutation.mutate({ id: plan.id, action: 'cancel', version: plan.version })}>{t('operationsCancel')}</Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {showTransport && canReadTransport && (
        <Card>
          <h2 className="text-base font-semibold">{t('operationsTransport')}</h2>
          {(transport.data?.items ?? []).length === 0 ? (
            <EmptyState message={t('operationsNoTransport')} />
          ) : (
            <ul className="mt-3 space-y-2">
              {transport.data?.items.map((assignment) => (
                <li key={assignment.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-3">
                  <div>
                    <p className="font-medium">{assignment.id}</p>
                    <p className="text-xs text-slate-500">{assignment.manifestId} · v{assignment.version}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={assignment.status} />
                    {canManageTransport && assignment.status === 'ASSIGNED' ? (
                      <Button onClick={() => transportMutation.mutate({ id: assignment.id, action: 'depart', version: assignment.version })}>{t('operationsDepart')}</Button>
                    ) : null}
                    {canManageTransport && assignment.status === 'DEPARTED' ? (
                      <Button onClick={() => transportMutation.mutate({ id: assignment.id, action: 'deliver', version: assignment.version })}>{t('operationsDeliver')}</Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {showTransport && canManageTransport && (
        <Card>
          <h2 className="text-base font-semibold">{t('operationsGps')}</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-5">
            <select
              aria-label={t('operationsAssignment')}
              className="rounded border p-2"
              value={gpsForm.assignmentId}
              onChange={(event) => setGpsForm({ ...gpsForm, assignmentId: event.target.value })}
            >
              <option value="">{t('operationsAssignment')}</option>
              {(transport.data?.items ?? []).map((item) => (
                <option key={item.id} value={item.id}>{item.id}</option>
              ))}
            </select>
            <select
              aria-label={t('operationsDriver')}
              className="rounded border p-2"
              value={gpsForm.driverId}
              onChange={(event) => setGpsForm({ ...gpsForm, driverId: event.target.value })}
            >
              <option value="">{t('operationsDriver')}</option>
              {(drivers.data?.items ?? []).map((item) => (
                <option key={item.id} value={item.id}>{item.employeeCode ?? item.id}</option>
              ))}
            </select>
            <input aria-label={t('operationsLatitude')} className="rounded border p-2" value={gpsForm.latitude} onChange={(event) => setGpsForm({ ...gpsForm, latitude: event.target.value })} />
            <input aria-label={t('operationsLongitude')} className="rounded border p-2" value={gpsForm.longitude} onChange={(event) => setGpsForm({ ...gpsForm, longitude: event.target.value })} />
            <Button onClick={() => gpsMutation.mutate()} disabled={!gpsForm.assignmentId || !gpsForm.driverId || !gpsForm.latitude || !gpsForm.longitude}>
              {t('operationsRecordGps')}
            </Button>
          </div>
          <p className="mt-2 text-xs text-slate-500">{t('operationsGpsCount')}: {gps.data?.total ?? 0}</p>
        </Card>
      )}

      {showTransport && canReadTransport && (
        <Card>
          <h2 className="text-base font-semibold">{t('operationsFleet')}</h2>
          <p className="mt-2 text-sm">{t('operationsDriversCount')}: {drivers.data?.total ?? 0}</p>
          <p className="text-sm">{t('operationsVehiclesCount')}: {vehicles.data?.total ?? 0}</p>
        </Card>
      )}

      {showTransport && canManageIncidents && (
        <Card>
          <h2 className="text-base font-semibold">{t('operationsNewIncident')}</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-5">
            <input
              aria-label={t('operationsManifestId')}
              className="rounded border p-2"
              value={incidentForm.manifestId}
              onChange={(event) => setIncidentForm({ ...incidentForm, manifestId: event.target.value })}
            />
            <select
              aria-label={t('operationsIncidentType')}
              className="rounded border p-2"
              value={incidentForm.type}
              onChange={(event) => setIncidentForm({ ...incidentForm, type: event.target.value })}
            >
              {['SPILL', 'ACCIDENT', 'DELAY', 'EQUIPMENT_FAILURE', 'DOCUMENTATION', 'OTHER'].map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
            <select
              aria-label={t('operationsSeverity')}
              className="rounded border p-2"
              value={incidentForm.severity}
              onChange={(event) => setIncidentForm({ ...incidentForm, severity: event.target.value })}
            >
              {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
            <input
              aria-label={t('operationsDescription')}
              className="rounded border p-2"
              value={incidentForm.description}
              onChange={(event) => setIncidentForm({ ...incidentForm, description: event.target.value })}
            />
            <Button onClick={() => incidentMutation.mutate()} disabled={!incidentForm.manifestId || !incidentForm.description}>
              {t('operationsReportIncident')}
            </Button>
          </div>
        </Card>
      )}

      {showTransport && canReadIncidents && (
        <Card>
          <h2 className="text-base font-semibold">{t('operationsIncidents')}</h2>
          {(incidents.data?.items ?? []).length === 0 ? (
            <EmptyState message={t('operationsNoIncidents')} />
          ) : (
            <ul className="mt-3 space-y-2">
              {incidents.data?.items.map((incident) => (
                <li key={incident.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-3">
                  <div>
                    <p className="font-medium">{incident.type} · {incident.description}</p>
                    <p className="text-xs text-slate-500">{incident.severity} · v{incident.version}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={incident.status} />
                    {canManageIncidents && incident.status === 'OPEN' ? (
                      <Button onClick={() => incidentActionMutation.mutate({ id: incident.id, action: 'investigate', version: incident.version })}>{t('operationsInvestigate')}</Button>
                    ) : null}
                    {canManageIncidents && ['OPEN', 'INVESTIGATING'].includes(incident.status) ? (
                      <Button onClick={() => incidentActionMutation.mutate({ id: incident.id, action: 'resolve', version: incident.version })}>{t('operationsResolve')}</Button>
                    ) : null}
                    {canManageIncidents && incident.status === 'RESOLVED' ? (
                      <Button onClick={() => incidentActionMutation.mutate({ id: incident.id, action: 'close', version: incident.version })}>{t('operationsClose')}</Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
