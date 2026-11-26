import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Card, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@wtp/ui';
import {
  createCorrectiveAction,
  createFinding,
  executeCorrectiveAction,
  executeFindingAction,
  fetchCorrectiveActions,
  fetchFindings,
  fetchInspectionFindingCategories,
  fetchInspections,
  fetchMe,
} from '../lib/api';

type FindingAction = 'acknowledge' | 'resolve' | 'close' | 'reopen';
type CorrectiveAction = 'start' | 'complete' | 'verify' | 'reopen';

const findingActions: FindingAction[] = ['acknowledge', 'resolve', 'close', 'reopen'];
const correctiveActions: CorrectiveAction[] = ['start', 'complete', 'verify', 'reopen'];
const severities = ['INFO', 'MINOR', 'MAJOR', 'CRITICAL'];

function newIdempotencyKey(prefix: string): string {
  const suffix = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${suffix}`;
}

interface FormState {
  reportId: string;
  category: string;
  severity: string;
  description: string;
  ruleReference: string;
  findingId: string;
  findingAction: FindingAction;
  correctiveFindingId: string;
  correctiveDescription: string;
  assignedToId: string;
  dueAt: string;
  correctiveId: string;
  correctiveAction: CorrectiveAction;
}

export function FindingsPage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>({
    reportId: '',
    category: '',
    severity: 'MINOR',
    description: '',
    ruleReference: '',
    findingId: '',
    findingAction: 'acknowledge',
    correctiveFindingId: '',
    correctiveDescription: '',
    assignedToId: '',
    dueAt: '',
    correctiveId: '',
    correctiveAction: 'start',
  });
  const [findingKey, setFindingKey] = useState(() => newIdempotencyKey('finding-create'));
  const [findingActionKey, setFindingActionKey] = useState(() => newIdempotencyKey('finding-action'));
  const [correctiveKey, setCorrectiveKey] = useState(() => newIdempotencyKey('corrective-create'));
  const [correctiveActionKey, setCorrectiveActionKey] = useState(() => newIdempotencyKey('corrective-action'));

  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe });
  const permissions = me.data?.permissions ?? [];
  const canRead = permissions.includes('inspection:read');
  const canManage = permissions.includes('inspection:manage');
  const reports = useQuery({ queryKey: ['inspections'], queryFn: () => fetchInspections({ pageSize: 100 }), enabled: canRead });
  const findings = useQuery({ queryKey: ['findings'], queryFn: () => fetchFindings({ pageSize: 100 }), enabled: canRead });
  const correctives = useQuery({ queryKey: ['corrective-actions'], queryFn: () => fetchCorrectiveActions({ pageSize: 100 }), enabled: canRead });
  const categories = useQuery({ queryKey: ['inspection-finding-categories'], queryFn: () => fetchInspectionFindingCategories(), enabled: canRead });

  const findingMutation = useMutation({
    mutationFn: () => {
      const payload = {
        category: form.category,
        severity: form.severity,
        description: form.description,
        ...(form.ruleReference ? { ruleReference: form.ruleReference } : {}),
      };
      return createFinding(form.reportId, payload, findingKey);
    },
    onSuccess: () => {
      setFindingKey(newIdempotencyKey('finding-create'));
      void queryClient.invalidateQueries();
    },
  });

  const findingActionMutation = useMutation({
    mutationFn: () => {
      const finding = (findings.data?.items ?? []).find((item) => item.id === form.findingId);
      if (!finding) throw new Error('Finding is required');
      const metadata = { notes: `${form.findingAction} finding` };
      return executeFindingAction(finding.id, form.findingAction, { version: finding.version, metadata }, findingActionKey);
    },
    onSuccess: () => {
      setFindingActionKey(newIdempotencyKey('finding-action'));
      void queryClient.invalidateQueries();
    },
  });

  const correctiveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        description: form.correctiveDescription,
        ...(form.assignedToId ? { assignedToId: form.assignedToId } : {}),
        ...(form.dueAt ? { dueAt: new Date(form.dueAt).toISOString() } : {}),
      };
      return createCorrectiveAction(form.correctiveFindingId, payload, correctiveKey);
    },
    onSuccess: () => {
      setCorrectiveKey(newIdempotencyKey('corrective-create'));
      void queryClient.invalidateQueries();
    },
  });

  const correctiveActionMutation = useMutation({
    mutationFn: () => {
      const action = (correctives.data?.items ?? []).find((item) => item.id === form.correctiveId);
      if (!action) throw new Error('Corrective action is required');
      const metadata = { notes: `${form.correctiveAction} corrective action` };
      return executeCorrectiveAction(action.id, form.correctiveAction, { version: action.version, metadata }, correctiveActionKey);
    },
    onSuccess: () => {
      setCorrectiveActionKey(newIdempotencyKey('corrective-action'));
      void queryClient.invalidateQueries();
    },
  });

  const loading = me.isLoading || reports.isLoading || findings.isLoading || correctives.isLoading || categories.isLoading;
  const error = me.error || reports.error || findings.error || correctives.error || categories.error
    || findingMutation.error || findingActionMutation.error || correctiveMutation.error || correctiveActionMutation.error;

  const categoryLabel = (code: string): string => {
    const category = categories.data?.items.find((item) => item.code === code);
    if (!category) return code;
    if (i18n.language.startsWith('fr')) return category.nameFr;
    if (i18n.language.startsWith('ar')) return category.nameAr;
    return category.nameEn;
  };
  const actionLabel = (value: string): string => t(`action${value.charAt(0).toUpperCase()}${value.slice(1)}`);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={t('inspectionError')} />;

  return (
    <>
      <PageHeader title={t('findings')} description={t('inspectionDescription')} />

      {canManage && (
        <>
          <Card>
            <h2 className="text-base font-semibold">{t('findingNew')}</h2>
            <div className="mt-3 grid gap-3 md:grid-cols-5">
              <select
                aria-label={t('inspections')}
                className="rounded border p-2"
                value={form.reportId}
                onChange={(event) => setForm({ ...form, reportId: event.target.value })}
              >
                <option value="">{t('inspections')}</option>
                {(reports.data?.items ?? []).map((item) => (
                  <option key={item.id} value={item.id}>{item.reference}</option>
                ))}
              </select>
              <select aria-label={t('findingCategory')} className="rounded border p-2" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
                <option value="">{t('findingCategory')}</option>
                {(categories.data?.items ?? []).map((item) => <option key={item.id} value={item.code}>{categoryLabel(item.code)}</option>)}
              </select>
              <select aria-label={t('findingSeverity')} className="rounded border p-2" value={form.severity} onChange={(event) => setForm({ ...form, severity: event.target.value })}>
                {severities.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
              <input aria-label={t('findingDescription')} className="rounded border p-2" placeholder={t('findingDescription')} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
              <Button disabled={!form.reportId || !form.category || !form.description || findingMutation.isPending} onClick={() => findingMutation.mutate()}>
                {t('findingCreate')}
              </Button>
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-4">
              <input aria-label={t('findingRuleReference')} className="rounded border p-2" placeholder={t('findingRuleReference')} value={form.ruleReference} onChange={(event) => setForm({ ...form, ruleReference: event.target.value })} />
              <select aria-label={t('findings')} className="rounded border p-2" value={form.findingId} onChange={(event) => setForm({ ...form, findingId: event.target.value })}>
                <option value="">{t('findings')}</option>
                {(findings.data?.items ?? []).map((item) => <option key={item.id} value={item.id}>{categoryLabel(item.category)} — {item.severity}</option>)}
              </select>
              <select aria-label={t('findingAction')} className="rounded border p-2" value={form.findingAction} onChange={(event) => setForm({ ...form, findingAction: event.target.value as FindingAction })}>
                {findingActions.map((item) => <option key={item} value={item}>{actionLabel(item)}</option>)}
              </select>
              <Button disabled={!form.findingId || findingActionMutation.isPending} onClick={() => findingActionMutation.mutate()}>
                {t('findingAction')}
              </Button>
            </div>
          </Card>

          <Card>
            <h2 className="text-base font-semibold">{t('correctiveNew')}</h2>
            <div className="mt-3 grid gap-3 md:grid-cols-5">
              <select aria-label={t('findings')} className="rounded border p-2" value={form.correctiveFindingId} onChange={(event) => setForm({ ...form, correctiveFindingId: event.target.value })}>
                <option value="">{t('findings')}</option>
                {(findings.data?.items ?? []).map((item) => <option key={item.id} value={item.id}>{categoryLabel(item.category)} — {item.severity}</option>)}
              </select>
              <input aria-label={t('correctiveDescription')} className="rounded border p-2" placeholder={t('correctiveDescription')} value={form.correctiveDescription} onChange={(event) => setForm({ ...form, correctiveDescription: event.target.value })} />
              <input aria-label={t('correctiveAssignee')} className="rounded border p-2" placeholder={t('correctiveAssignee')} value={form.assignedToId} onChange={(event) => setForm({ ...form, assignedToId: event.target.value })} />
              <input aria-label={t('correctiveDueAt')} className="rounded border p-2" type="datetime-local" value={form.dueAt} onChange={(event) => setForm({ ...form, dueAt: event.target.value })} />
              <Button disabled={!form.correctiveFindingId || !form.correctiveDescription || correctiveMutation.isPending} onClick={() => correctiveMutation.mutate()}>
                {t('correctiveCreate')}
              </Button>
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <select aria-label={t('findingCorrectiveActions')} className="rounded border p-2" value={form.correctiveId} onChange={(event) => setForm({ ...form, correctiveId: event.target.value })}>
                <option value="">{t('findingCorrectiveActions')}</option>
                {(correctives.data?.items ?? []).map((item) => <option key={item.id} value={item.id}>{item.description}</option>)}
              </select>
              <select aria-label={t('findingAction')} className="rounded border p-2" value={form.correctiveAction} onChange={(event) => setForm({ ...form, correctiveAction: event.target.value as CorrectiveAction })}>
                {correctiveActions.map((item) => <option key={item} value={item}>{actionLabel(item)}</option>)}
              </select>
              <Button disabled={!form.correctiveId || correctiveActionMutation.isPending} onClick={() => correctiveActionMutation.mutate()}>
                {t('correctiveExecute')}
              </Button>
            </div>
          </Card>
        </>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="text-base font-semibold">{t('findings')}</h2>
          <div className="mt-2 space-y-2">
            {(findings.data?.items ?? []).map((item) => (
              <div key={item.id} className="flex items-center justify-between rounded border p-2 text-sm">
                <span>{categoryLabel(item.category)} — {t(`severity${item.severity.charAt(0)}${item.severity.slice(1).toLowerCase()}`)}</span>
                <StatusBadge status={item.status} />
              </div>
            ))}
            {findings.data?.items.length === 0 && <EmptyState message={t('inspectionNoData')} />}
          </div>
        </Card>
        <Card>
          <h2 className="text-base font-semibold">{t('findingCorrectiveActions')}</h2>
          <div className="mt-2 space-y-2">
            {(correctives.data?.items ?? []).map((item) => (
              <div key={item.id} className="flex items-center justify-between rounded border p-2 text-sm">
                <span>{item.description}</span>
                <StatusBadge status={item.status} />
              </div>
            ))}
            {correctives.data?.items.length === 0 && <EmptyState message={t('inspectionNoData')} />}
          </div>
        </Card>
      </div>
    </>
  );
}
