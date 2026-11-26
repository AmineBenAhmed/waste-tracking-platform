import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  StatusBadge,
  Timeline,
  type TimelineItem,
} from '@wtp/ui';
import {
  createManifest,
  executeManifestAction,
  fetchEstablishments,
  fetchManifest,
  fetchManifestEvents,
  fetchManifests,
  fetchMe,
  fetchWasteCodes,
  type ManifestItem,
  type ManifestQuery,
} from '../lib/api';

const inputClass = 'mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm';
const labelClass = 'block text-sm font-medium text-slate-700';

const actionKeys: Record<string, string> = {
  submit: 'manifestSubmit',
  confirm: 'manifestConfirm',
  assignTransporter: 'manifestAssignTransporter',
  collect: 'manifestCollect',
  depart: 'manifestDepart',
  receive: 'manifestReceive',
  partiallyReceive: 'manifestPartiallyReceive',
  startTreatment: 'manifestStartTreatment',
  completeTreatment: 'manifestCompleteTreatment',
  close: 'manifestClose',
  reject: 'manifestReject',
  reportIncident: 'manifestReportIncident',
  return: 'manifestReturn',
  cancel: 'manifestCancel',
};

const actionsByStatus: Record<string, Array<{ action: string; permission: string }>> = {
  DRAFT: [
    { action: 'submit', permission: 'manifest:submit' },
    { action: 'cancel', permission: 'manifest:cancel' },
  ],
  SUBMITTED: [
    { action: 'confirm', permission: 'manifest:confirm' },
    { action: 'cancel', permission: 'manifest:cancel' },
  ],
  PRODUCER_CONFIRMED: [{ action: 'assignTransporter', permission: 'manifest:assign-transporter' }],
  TRANSPORTER_ASSIGNED: [{ action: 'collect', permission: 'manifest:collect' }],
  COLLECTED: [
    { action: 'depart', permission: 'manifest:collect' },
    { action: 'receive', permission: 'manifest:receive' },
    { action: 'partiallyReceive', permission: 'manifest:receive' },
    { action: 'reportIncident', permission: 'manifest:incident' },
  ],
  IN_TRANSIT: [
    { action: 'receive', permission: 'manifest:receive' },
    { action: 'partiallyReceive', permission: 'manifest:receive' },
    { action: 'reject', permission: 'manifest:reject' },
    { action: 'reportIncident', permission: 'manifest:incident' },
  ],
  RECEIVED: [
    { action: 'startTreatment', permission: 'manifest:treat' },
    { action: 'reject', permission: 'manifest:reject' },
  ],
  PARTIALLY_RECEIVED: [{ action: 'startTreatment', permission: 'manifest:treat' }],
  TREATMENT_IN_PROGRESS: [{ action: 'completeTreatment', permission: 'manifest:treat' }],
  TREATMENT_COMPLETED: [{ action: 'close', permission: 'manifest:close' }],
  REJECTED: [{ action: 'return', permission: 'manifest:return' }],
};

interface ActionVariables {
  manifest: ManifestItem;
  action: string;
  metadata: Record<string, unknown>;
}

export function ManifestPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [includeDemo, setIncludeDemo] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [reason, setReason] = useState('');
  const [transporterOrganizationId, setTransporterOrganizationId] = useState('');
  const [form, setForm] = useState({
    producerEstablishmentId: '',
    wasteCodeId: '',
    description: '',
    quantity: '',
    unitCode: 'kg',
  });

  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe, retry: false });
  const permissions: string[] = me.data?.permissions ?? [];
  const activeOrganizationId = me.data?.activeOrganizationId ?? null;
  const manifests = useQuery({
    queryKey: ['manifests', status, includeDemo],
    queryFn: () =>
      fetchManifests({
        status: (status || undefined) as ManifestQuery['status'],
        includeDemo,
        pageSize: 100,
      }),
  });
  const wasteCodes = useQuery({
    queryKey: ['manifest', 'waste-codes'],
    queryFn: () => fetchWasteCodes({ pageSize: 100 }),
  });
  const establishments = useQuery({
    queryKey: ['manifest', 'establishments', activeOrganizationId],
    queryFn: () => fetchEstablishments(activeOrganizationId!),
    enabled: Boolean(activeOrganizationId),
  });
  const detail = useQuery({
    queryKey: ['manifest', 'detail', selectedId],
    queryFn: () => fetchManifest(selectedId!),
    enabled: Boolean(selectedId),
    retry: false,
  });
  const events = useQuery({
    queryKey: ['manifest', 'events', selectedId],
    queryFn: () => fetchManifestEvents(selectedId!),
    enabled: Boolean(selectedId),
    retry: false,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['manifests'] });
    void queryClient.invalidateQueries({ queryKey: ['manifest'] });
    setFormError('');
  };

  const createMutation = useMutation({
    mutationFn: () =>
      createManifest(
        {
          producerEstablishmentId: form.producerEstablishmentId,
          wasteCodeId: form.wasteCodeId,
          description: form.description,
          quantity: form.quantity,
          unitCode: form.unitCode,
        },
        globalThis.crypto.randomUUID(),
      ),
    onSuccess: invalidate,
  });

  const actionMutation = useMutation({
    mutationFn: ({ manifest, action, metadata }: ActionVariables) => {
      const idempotencyKey = globalThis.crypto.randomUUID();
      return executeManifestAction(
        manifest.id,
        action,
        { version: manifest.version, metadata, idempotencyKey },
        idempotencyKey,
      );
    },
    onSuccess: invalidate,
  });

  function submitCreate() {
    if (!form.producerEstablishmentId || !form.wasteCodeId || !form.description || !form.quantity) {
      setFormError(t('manifestRequiredFields'));
      return;
    }
    setFormError('');
    createMutation.mutate();
  }

  function runAction(action: string) {
    if (!detail.data) return;
    let metadata: Record<string, unknown> = {};
    if (action === 'assignTransporter' && transporterOrganizationId) {
      metadata = { transporterOrganizationId };
    }
    if (['reject', 'reportIncident'].includes(action)) {
      if (!reason) {
        setFormError(t('manifestRequiredFields'));
        return;
      }
      metadata = { reason };
    }
    setFormError('');
    actionMutation.mutate({ manifest: detail.data, action, metadata });
  }

  const timelineItems: TimelineItem[] = (events.data?.items ?? []).map((event) => ({
    id: event.id,
    title: event.eventType,
    description: `${event.previousStatus ?? '—'} → ${event.newStatus}`,
    timestamp: event.createdAt,
  }));
  const canCreate = permissions.includes('manifest:create') && Boolean(activeOrganizationId);

  return (
    <>
      <PageHeader title={t('manifests')} description={t('manifestDescription')} />
      {formError || createMutation.isError || actionMutation.isError ? (
        <div className="mb-4">
          <ErrorState message={formError || t('manifestError')} />
        </div>
      ) : null}

      {canCreate ? (
        <Card title={t('manifestCreate')} className="mb-5">
          <div className="grid gap-3 md:grid-cols-2">
            <label className={labelClass}>
              {t('manifestEstablishment')}
              <select
                className={inputClass}
                value={form.producerEstablishmentId}
                onChange={(event) => setForm({ ...form, producerEstablishmentId: event.target.value })}
              >
                <option value="">—</option>
                {(establishments.data?.items ?? []).map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              {t('manifestWasteCode')}
              <select
                className={inputClass}
                value={form.wasteCodeId}
                onChange={(event) => setForm({ ...form, wasteCodeId: event.target.value })}
              >
                <option value="">—</option>
                {(wasteCodes.data?.items ?? []).map((item) => (
                  <option key={item.id} value={item.id}>{item.code}</option>
                ))}
              </select>
            </label>
            <label className={`${labelClass} md:col-span-2`}>
              {t('manifestDescriptionField')}
              <textarea
                className={inputClass}
                rows={2}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </label>
            <label className={labelClass}>
              {t('manifestQuantity')}
              <input
                className={inputClass}
                value={form.quantity}
                onChange={(event) => setForm({ ...form, quantity: event.target.value })}
              />
            </label>
            <label className={labelClass}>
              {t('manifestUnit')}
              <input
                className={inputClass}
                value={form.unitCode}
                onChange={(event) => setForm({ ...form, unitCode: event.target.value })}
              />
            </label>
          </div>
          <div className="mt-4">
            <Button onClick={submitCreate} disabled={createMutation.isPending}>{t('manifestCreate')}</Button>
          </div>
        </Card>
      ) : null}

      <Card className="mb-5">
        <div className="mb-4 flex flex-wrap items-end gap-4">
          <label className={`${labelClass} min-w-64 flex-1`}>
            {t('manifestStatus')}
            <select className={inputClass} value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">—</option>
              {(manifestStatusOptions).map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={includeDemo} onChange={(event) => setIncludeDemo(event.target.checked)} />
            {t('manifestIncludeDemo')}
          </label>
        </div>
        {manifests.isPending ? <LoadingState /> : null}
        {manifests.isError ? <ErrorState message={t('manifestError')} /> : null}
        {manifests.data?.items.length === 0 ? <EmptyState message={t('manifestNoManifests')} /> : null}
        <div className="space-y-2">
          {(manifests.data?.items ?? []).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className="flex w-full flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 p-3 text-start text-sm hover:bg-slate-50"
            >
              <span className="font-mono font-semibold text-slate-900">{item.reference}</span>
              <span className="text-slate-600">{item.description}</span>
              <span className="flex items-center gap-2 text-xs text-slate-500">
                <StatusBadge status={item.status} />
                <span>{item.quantity} {item.unitCode}</span>
                {item.isDemo ? <span className="font-medium text-amber-700">DEMO</span> : null}
              </span>
            </button>
          ))}
        </div>
      </Card>

      {selectedId ? (
        <Card title={t('manifestDetail')}>
          {detail.isPending || events.isPending ? <LoadingState /> : null}
          {detail.isError || events.isError ? <ErrorState message={t('manifestError')} /> : null}
          {detail.data ? (
            <>
              <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-slate-600">
                <span className="font-mono font-semibold text-slate-900">{detail.data.reference}</span>
                <StatusBadge status={detail.data.status} />
                <span>{t('manifestVersion')} {detail.data.version}</span>
                <span>{detail.data.quantity} {detail.data.unitCode}</span>
              </div>
              <label className={`${labelClass} mb-4`}>
                {t('manifestAssignTransporter')}
                <input
                  className={inputClass}
                  value={transporterOrganizationId}
                  onChange={(event) => setTransporterOrganizationId(event.target.value)}
                />
              </label>
              <label className={`${labelClass} mb-5`}>
                {t('manifestReason')}
                <input className={inputClass} value={reason} onChange={(event) => setReason(event.target.value)} />
              </label>
              <div className="mb-6 flex flex-wrap gap-2">
                {(actionsByStatus[detail.data.status] ?? [])
                  .filter((item) => permissions.includes(item.permission))
                  .map((item) => (
                    <Button
                      key={item.action}
                      variant="secondary"
                      onClick={() => runAction(item.action)}
                      disabled={actionMutation.isPending}
                    >
                      {t(actionKeys[item.action] ?? item.action)}
                    </Button>
                  ))}
              </div>
              <h3 className="mb-3 text-sm font-semibold text-slate-800">{t('manifestTimeline')}</h3>
              <Timeline items={timelineItems} />
            </>
          ) : null}
        </Card>
      ) : null}
    </>
  );
}

const manifestStatusOptions = [
  'DRAFT',
  'SUBMITTED',
  'PRODUCER_CONFIRMED',
  'TRANSPORTER_ASSIGNED',
  'COLLECTED',
  'IN_TRANSIT',
  'RECEIVED',
  'PARTIALLY_RECEIVED',
  'TREATMENT_IN_PROGRESS',
  'TREATMENT_COMPLETED',
  'CLOSED',
  'REJECTED',
  'CANCELLED',
  'INCIDENT_REPORTED',
  'RETURNED',
] as const;
