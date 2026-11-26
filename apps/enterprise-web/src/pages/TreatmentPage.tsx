import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Card, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@wtp/ui';
import {
  executeManifestAction,
  fetchFinalDestinations,
  fetchManifests,
  fetchMe,
  fetchReceptions,
  fetchTreatmentCertificates,
  fetchTreatmentEvents,
  fetchTreatmentFacilities,
  fetchTreatmentMethods,
  fetchTreatmentOperations,
} from '../lib/api';

type TreatmentAction = 'receive' | 'partiallyReceive' | 'startTreatment' | 'completeTreatment' | 'close';

const actions: TreatmentAction[] = ['receive', 'partiallyReceive', 'startTreatment', 'completeTreatment', 'close'];

function keyFor(prefix: string, scope: string): string {
  let hash = 2166136261;
  for (let index = 0; index < scope.length; index += 1) {
    hash ^= scope.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${prefix}-${(hash >>> 0).toString(36)}`;
}

function metadataFor(action: TreatmentAction, form: FormState, unitCode?: string): Record<string, unknown> {
  if (action === 'receive' || action === 'partiallyReceive') {
    return {
      receivedQuantity: form.receivedQuantity,
      acceptedQuantity: form.acceptedQuantity,
      rejectedQuantity: form.rejectedQuantity || '0',
      ...(unitCode ? { unitCode } : {}),
      notes: form.notes,
    };
  }
  if (action === 'startTreatment') return { methodId: form.methodId || undefined };
  if (action === 'completeTreatment') {
    return {
      processedQuantity: form.processedQuantity,
      destinationName: form.destinationName,
      destinationType: form.destinationType,
      address: form.address,
      notes: form.notes,
    };
  }
  return {};
}

interface FormState {
  manifestId: string;
  action: TreatmentAction;
  receivedQuantity: string;
  acceptedQuantity: string;
  rejectedQuantity: string;
  methodId: string;
  processedQuantity: string;
  destinationName: string;
  destinationType: string;
  address: string;
  notes: string;
}

export function TreatmentPage({ mode = 'operations', view = 'all' }: { mode?: 'operations' | 'oversight'; view?: 'all' | 'facilities' | 'treatments' }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>({
    manifestId: '',
    action: 'receive',
    receivedQuantity: '',
    acceptedQuantity: '',
    rejectedQuantity: '0',
    methodId: '',
    processedQuantity: '',
    destinationName: '',
    destinationType: '',
    address: '',
    notes: '',
  });

  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe });
  const permissions = me.data?.permissions ?? [];
  const canReadTreatment = permissions.includes('treatment:read');
  const canManageTreatment = permissions.includes('treatment:manage');
  const canReadManifests = permissions.includes('manifest:read');
  const showFacilities = view === 'all' || view === 'facilities';
  const showTreatments = view === 'all' || view === 'treatments';

  const manifests = useQuery({
    queryKey: ['treatment-manifests'],
    queryFn: () => fetchManifests({ pageSize: 100 }),
    enabled: mode === 'operations' && canReadManifests && canManageTreatment,
  });
  const facilities = useQuery({ queryKey: ['treatment-facilities'], queryFn: () => fetchTreatmentFacilities({ pageSize: 100 }), enabled: canReadTreatment && showFacilities });
  const methods = useQuery({ queryKey: ['treatment-methods'], queryFn: () => fetchTreatmentMethods({ pageSize: 100 }), enabled: mode === 'operations' && canManageTreatment });
  const receptions = useQuery({ queryKey: ['treatment-receptions'], queryFn: () => fetchReceptions({ pageSize: 100 }), enabled: canReadTreatment && showTreatments });
  const operations = useQuery({ queryKey: ['treatment-operations'], queryFn: () => fetchTreatmentOperations({ pageSize: 100 }), enabled: canReadTreatment && showTreatments });
  const certificates = useQuery({ queryKey: ['treatment-certificates'], queryFn: () => fetchTreatmentCertificates({ pageSize: 100 }), enabled: canReadTreatment && showTreatments });
  const destinations = useQuery({ queryKey: ['treatment-destinations'], queryFn: () => fetchFinalDestinations({ pageSize: 100 }), enabled: canReadTreatment && showTreatments });
  const events = useQuery({ queryKey: ['treatment-events'], queryFn: () => fetchTreatmentEvents({ pageSize: 100 }), enabled: canReadTreatment && showTreatments });

  const selected = (manifests.data?.items ?? []).find((item) => item.id === form.manifestId);
  const actionMutation = useMutation({
    mutationFn: (input: { id: string; version: number; action: TreatmentAction }) => {
      const metadata = metadataFor(input.action, form, selected?.unitCode);
      const key = keyFor('treatment', `${input.id}:${input.version}:${input.action}:${JSON.stringify(metadata)}`);
      return executeManifestAction(input.id, input.action, {
        version: input.version,
        metadata,
        idempotencyKey: key,
      }, key);
    },
    onSuccess: () => void queryClient.invalidateQueries(),
  });

  const loading = me.isLoading || facilities.isLoading || methods.isLoading || receptions.isLoading || operations.isLoading || certificates.isLoading || destinations.isLoading || events.isLoading || manifests.isLoading;
  const error = me.error || facilities.error || methods.error || receptions.error || operations.error || certificates.error || destinations.error || events.error || manifests.error || actionMutation.error;

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={t('treatmentError')} />;

  return (
    <>
      <PageHeader title={view === 'facilities' ? t('facilities') : t('treatment')} description={t('treatmentDescription')} />

      {mode === 'operations' && canManageTreatment && (
        <Card>
          <h2 className="text-base font-semibold">{t('treatmentAction')}</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-4">
            <select
              aria-label={t('treatmentManifest')}
              className="rounded border p-2"
              value={form.manifestId}
              onChange={(event) => setForm({ ...form, manifestId: event.target.value })}
            >
              <option value="">{t('treatmentManifest')}</option>
              {(manifests.data?.items ?? []).map((item) => (
                <option key={item.id} value={item.id}>{item.reference} — {item.status}</option>
              ))}
            </select>
            <select
              aria-label={t('treatmentAction')}
              className="rounded border p-2"
              value={form.action}
              onChange={(event) => setForm({ ...form, action: event.target.value as TreatmentAction })}
            >
              {actions.map((item) => (
                <option key={item} value={item}>{t(`manifest${item.charAt(0).toUpperCase()}${item.slice(1)}`)}</option>
              ))}
            </select>
            {(form.action === 'receive' || form.action === 'partiallyReceive') && (
              <>
                <input aria-label={t('treatmentReceivedQty')} className="rounded border p-2" placeholder={t('treatmentReceivedQty')} value={form.receivedQuantity} onChange={(event) => setForm({ ...form, receivedQuantity: event.target.value })} />
                <input aria-label={t('treatmentAcceptedQty')} className="rounded border p-2" placeholder={t('treatmentAcceptedQty')} value={form.acceptedQuantity} onChange={(event) => setForm({ ...form, acceptedQuantity: event.target.value })} />
                <input aria-label={t('treatmentRejectedQty')} className="rounded border p-2" placeholder={t('treatmentRejectedQty')} value={form.rejectedQuantity} onChange={(event) => setForm({ ...form, rejectedQuantity: event.target.value })} />
              </>
            )}
            {form.action === 'startTreatment' && (
              <select
                aria-label={t('treatmentMethod')}
                className="rounded border p-2"
                value={form.methodId}
                onChange={(event) => setForm({ ...form, methodId: event.target.value })}
              >
                <option value="">{t('treatmentMethod')}</option>
                {(methods.data?.items ?? []).filter((item) => item.isActive && !item.isDemo).map((item) => (
                  <option key={item.id} value={item.id}>{item.nameFr || item.code}</option>
                ))}
              </select>
            )}
            {form.action === 'completeTreatment' && (
              <>
                <input aria-label={t('treatmentProcessedQty')} className="rounded border p-2" placeholder={t('treatmentProcessedQty')} value={form.processedQuantity} onChange={(event) => setForm({ ...form, processedQuantity: event.target.value })} />
                <input aria-label={t('treatmentDestination')} className="rounded border p-2" placeholder={t('treatmentDestination')} value={form.destinationName} onChange={(event) => setForm({ ...form, destinationName: event.target.value })} />
                <input aria-label={t('treatmentDestinationType')} className="rounded border p-2" placeholder={t('treatmentDestinationType')} value={form.destinationType} onChange={(event) => setForm({ ...form, destinationType: event.target.value })} />
                <input aria-label={t('treatmentAddress')} className="rounded border p-2" placeholder={t('treatmentAddress')} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} />
              </>
            )}
            <Button
              disabled={!selected || actionMutation.isPending}
              onClick={() => selected && actionMutation.mutate({ id: selected.id, version: selected.version, action: form.action })}
            >
              {t('treatmentExecute')}
            </Button>
          </div>
        </Card>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {showFacilities && (
        <Card>
          <h2 className="text-base font-semibold">{t('treatmentFacilities')}</h2>
          <div className="mt-2 space-y-2">
            {(facilities.data?.items ?? []).map((item) => (
              <div key={item.id} className="flex items-center justify-between rounded border p-2 text-sm">
                <span>{item.facilityType}</span>
                <StatusBadge status={item.operatingStatus} />
              </div>
            ))}
            {facilities.data?.items.length === 0 && <EmptyState message={t('treatmentNoData')} />}
          </div>
        </Card>
        )}
        {showTreatments && (
        <>
        <Card>
          <h2 className="text-base font-semibold">{t('treatmentReceptions')}</h2>
          <div className="mt-2 space-y-2">
            {(receptions.data?.items ?? []).map((item) => (
              <div key={item.id} className="rounded border p-2 text-sm">
                {item.receivedQuantity} / {item.acceptedQuantity} {item.unitCode}
              </div>
            ))}
            {receptions.data?.items.length === 0 && <EmptyState message={t('treatmentNoData')} />}
          </div>
        </Card>
        <Card>
          <h2 className="text-base font-semibold">{t('treatmentOperations')}</h2>
          <div className="mt-2 space-y-2">
            {(operations.data?.items ?? []).map((item) => (
              <div key={item.id} className="flex items-center justify-between rounded border p-2 text-sm">
                <span>{item.processedQuantity} {item.unitCode}</span>
                <StatusBadge status={item.status} />
              </div>
            ))}
            {operations.data?.items.length === 0 && <EmptyState message={t('treatmentNoData')} />}
          </div>
        </Card>
        <Card>
          <h2 className="text-base font-semibold">{t('treatmentCertificates')}</h2>
          <div className="mt-2 space-y-2">
            {(certificates.data?.items ?? []).map((item) => (
              <div key={item.id} className="rounded border p-2 text-sm">{item.certificateNumber}</div>
            ))}
            {certificates.data?.items.length === 0 && <EmptyState message={t('treatmentNoData')} />}
          </div>
        </Card>
        <Card>
          <h2 className="text-base font-semibold">{t('treatmentDestinations')}</h2>
          <div className="mt-2 space-y-2">
            {(destinations.data?.items ?? []).map((item) => (
              <div key={item.id} className="rounded border p-2 text-sm">{item.destinationName} — {item.quantity} {item.unitCode}</div>
            ))}
            {destinations.data?.items.length === 0 && <EmptyState message={t('treatmentNoData')} />}
          </div>
        </Card>
        <Card>
          <h2 className="text-base font-semibold">{t('treatmentTimeline')}</h2>
          <div className="mt-2 space-y-2">
            {(events.data?.items ?? []).map((item) => (
              <div key={item.id} className="rounded border p-2 text-sm">{item.eventType} — {item.manifestReference}</div>
            ))}
            {events.data?.items.length === 0 && <EmptyState message={t('treatmentNoData')} />}
          </div>
        </Card>
        </>
        )}
      </div>
    </>
  );
}
