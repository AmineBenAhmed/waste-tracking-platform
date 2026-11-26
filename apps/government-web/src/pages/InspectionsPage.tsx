import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Card, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@wtp/ui';
import {
  createInspection,
  executeInspectionAction,
  fetchInspections,
  fetchManifests,
  fetchMe,
  fetchOrganizations,
  fetchTreatmentFacilities,
} from '../lib/api';

type TargetType = 'organization' | 'manifest' | 'facility';
type InspectionAction = 'schedule' | 'start' | 'complete' | 'cancel';

const targetTypes: TargetType[] = ['organization', 'manifest', 'facility'];
const actions: InspectionAction[] = ['schedule', 'start', 'complete', 'cancel'];

function newIdempotencyKey(prefix: string): string {
  const suffix = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${suffix}`;
}

interface FormState {
  targetType: TargetType;
  targetId: string;
  scheduledAt: string;
  summary: string;
  reportId: string;
  action: InspectionAction;
}

export function InspectionsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>({
    targetType: 'organization',
    targetId: '',
    scheduledAt: '',
    summary: '',
    reportId: '',
    action: 'schedule',
  });
  const [createKey, setCreateKey] = useState(() => newIdempotencyKey('inspection-create'));
  const [actionKey, setActionKey] = useState(() => newIdempotencyKey('inspection-action'));

  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe });
  const permissions = me.data?.permissions ?? [];
  const canRead = permissions.includes('inspection:read');
  const canManage = permissions.includes('inspection:manage');
  const inspections = useQuery({ queryKey: ['inspections'], queryFn: () => fetchInspections({ pageSize: 100 }), enabled: canRead });
  const organizations = useQuery({ queryKey: ['organizations'], queryFn: () => fetchOrganizations(), enabled: canManage });
  const manifests = useQuery({ queryKey: ['inspection-manifests'], queryFn: () => fetchManifests({ pageSize: 100 }), enabled: canManage });
  const facilities = useQuery({ queryKey: ['inspection-facilities'], queryFn: () => fetchTreatmentFacilities({ pageSize: 100 }), enabled: canManage });

  const createMutation = useMutation({
    mutationFn: () => {
      const payload = {
        ...(form.targetType === 'organization' ? { organizationId: form.targetId } : {}),
        ...(form.targetType === 'manifest' ? { manifestId: form.targetId } : {}),
        ...(form.targetType === 'facility' ? { facilityId: form.targetId } : {}),
        ...(form.scheduledAt ? { scheduledAt: new Date(form.scheduledAt).toISOString() } : {}),
        ...(form.summary ? { summary: form.summary } : {}),
      };
      return createInspection(payload, createKey);
    },
    onSuccess: () => {
      setCreateKey(newIdempotencyKey('inspection-create'));
      void queryClient.invalidateQueries();
    },
  });

  const actionMutation = useMutation({
    mutationFn: () => {
      const report = (inspections.data?.items ?? []).find((item) => item.id === form.reportId);
      if (!report) throw new Error('Inspection report is required');
      const metadata = { notes: `${form.action} inspection` };
      return executeInspectionAction(report.id, form.action, { version: report.version, metadata }, actionKey);
    },
    onSuccess: () => {
      setActionKey(newIdempotencyKey('inspection-action'));
      void queryClient.invalidateQueries();
    },
  });

  const loading = me.isLoading || inspections.isLoading || organizations.isLoading || manifests.isLoading || facilities.isLoading;
  const error = me.error || inspections.error || organizations.error || manifests.error || facilities.error || createMutation.error || actionMutation.error;

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={t('inspectionError')} />;

  const targetOptions =
    form.targetType === 'manifest'
      ? (manifests.data?.items ?? []).map((item) => ({ id: item.id, label: item.reference }))
      : form.targetType === 'facility'
        ? (facilities.data?.items ?? []).map((item) => ({ id: item.id, label: item.facilityType }))
        : (organizations.data?.items ?? []).map((item) => ({ id: item.id, label: item.legalName }));

  return (
    <>
      <PageHeader title={t('inspections')} description={t('inspectionDescription')} />

      {canManage && (
        <Card>
          <h2 className="text-base font-semibold">{t('inspectionNew')}</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-4">
            <select
              aria-label={t('inspectionTargetType')}
              className="rounded border p-2"
              value={form.targetType}
              onChange={(event) => setForm({ ...form, targetType: event.target.value as TargetType, targetId: '' })}
            >
              {targetTypes.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <select
              aria-label={t('inspectionTarget')}
              className="rounded border p-2"
              value={form.targetId}
              onChange={(event) => setForm({ ...form, targetId: event.target.value })}
            >
              <option value="">{t('inspectionTarget')}</option>
              {targetOptions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
            <input
              aria-label={t('inspectionScheduledAt')}
              className="rounded border p-2"
              type="datetime-local"
              value={form.scheduledAt}
              onChange={(event) => setForm({ ...form, scheduledAt: event.target.value })}
            />
            <input
              aria-label={t('inspectionSummary')}
              className="rounded border p-2"
              placeholder={t('inspectionSummary')}
              value={form.summary}
              onChange={(event) => setForm({ ...form, summary: event.target.value })}
            />
            <Button disabled={!form.targetId || createMutation.isPending} onClick={() => createMutation.mutate()}>
              {t('inspectionCreate')}
            </Button>
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <select
              aria-label={t('inspections')}
              className="rounded border p-2"
              value={form.reportId}
              onChange={(event) => setForm({ ...form, reportId: event.target.value })}
            >
              <option value="">{t('inspections')}</option>
              {(inspections.data?.items ?? []).map((item) => (
                <option key={item.id} value={item.id}>{item.reference} — {item.status}</option>
              ))}
            </select>
            <select
              aria-label={t('inspectionAction')}
              className="rounded border p-2"
              value={form.action}
              onChange={(event) => setForm({ ...form, action: event.target.value as InspectionAction })}
            >
              {actions.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <Button disabled={!form.reportId || actionMutation.isPending} onClick={() => actionMutation.mutate()}>
              {t('inspectionExecute')}
            </Button>
          </div>
        </Card>
      )}

      <Card>
        <h2 className="text-base font-semibold">{t('inspections')}</h2>
        <div className="mt-2 space-y-2">
          {(inspections.data?.items ?? []).map((item) => (
            <div key={item.id} className="flex items-center justify-between rounded border p-2 text-sm">
              <span>{item.reference}</span>
              <StatusBadge status={item.status} />
            </div>
          ))}
          {inspections.data?.items.length === 0 && <EmptyState message={t('inspectionNoData')} />}
        </div>
      </Card>
    </>
  );
}
