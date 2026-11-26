import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button, Card, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@wtp/ui';
import {
  createCatalogRule,
  createWasteCode,
  fetchCatalogRules,
  fetchMe,
  fetchWasteCodes,
  type CreateCatalogRuleInput,
  type CreateWasteCodeInput,
} from '../lib/api';

const inputClass = 'mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm';
const labelClass = 'block text-sm font-medium text-slate-700';

export function CatalogPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [includeDemo, setIncludeDemo] = useState(false);
  const [formError, setFormError] = useState('');
  const [codeForm, setCodeForm] = useState({ code: '', nameFr: '', nameEn: '', nameAr: '', source: 'DEMO', isDemo: true });
  const [ruleForm, setRuleForm] = useState({
    code: '',
    nameFr: '',
    scope: 'GLOBAL',
    ruleConfig: '{"maxQuantityKg":1000}',
    source: 'DEMO',
    isDemo: true,
  });

  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe, retry: false });
  const canManage = me.data?.permissions.includes('catalog:manage') ?? false;
  const wasteCodes = useQuery({
    queryKey: ['catalog', 'waste-codes', search, includeDemo],
    queryFn: () => fetchWasteCodes({ search: search || undefined, includeDemo, pageSize: 100 }),
  });
  const rules = useQuery({
    queryKey: ['catalog', 'rules', includeDemo],
    queryFn: () => fetchCatalogRules({ includeDemo, pageSize: 100 }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['catalog'] });
    setFormError('');
  };

  const createCode = useMutation({
    mutationFn: (input: CreateWasteCodeInput) => createWasteCode(input),
    onSuccess: invalidate,
  });

  const createRuleMutation = useMutation({
    mutationFn: (input: CreateCatalogRuleInput) => createCatalogRule(input),
    onSuccess: invalidate,
  });

  function submitWasteCode() {
    setFormError('');
    createCode.mutate({
      code: codeForm.code,
      nameFr: codeForm.nameFr,
      nameEn: codeForm.nameEn,
      nameAr: codeForm.nameAr,
      source: codeForm.source,
      isDemo: codeForm.isDemo,
    });
  }

  function submitRule() {
    setFormError('');
    let ruleConfig: Record<string, unknown>;
    try {
      const parsed = JSON.parse(ruleForm.ruleConfig) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid');
      ruleConfig = parsed as Record<string, unknown>;
    } catch {
      setFormError('Invalid JSON');
      return;
    }
    createRuleMutation.mutate({
      code: ruleForm.code,
      nameFr: ruleForm.nameFr,
      nameEn: ruleForm.nameFr,
      nameAr: ruleForm.nameFr,
      scope: ruleForm.scope,
      ruleConfig,
      effectiveFrom: new Date().toISOString(),
      source: ruleForm.source,
      isDemo: ruleForm.isDemo,
    });
  }

  return (
    <>
      <PageHeader title={t('catalog')} description={t('catalogDescription')} />
      {formError || createCode.isError || createRuleMutation.isError ? (
        <div className="mb-4">
          <ErrorState message={formError || t('catalogError')} />
        </div>
      ) : null}
      {createCode.isSuccess || createRuleMutation.isSuccess ? (
        <div className="mb-4 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-700">{t('catalogCreated')}</div>
      ) : null}
      {!canManage ? <div className="mb-4 text-sm text-slate-500">{t('catalogReadOnlyNotice')}</div> : null}

      {canManage ? (
        <div className="mb-5 grid gap-4 lg:grid-cols-2">
          <Card title={t('catalogCreateWasteCode')}>
            <div className="grid gap-3">
              <label className={labelClass}>{t('catalogCode')}<input className={inputClass} value={codeForm.code} onChange={(event) => setCodeForm({ ...codeForm, code: event.target.value })} /></label>
              <label className={labelClass}>{t('catalogNameFr')}<input className={inputClass} value={codeForm.nameFr} onChange={(event) => setCodeForm({ ...codeForm, nameFr: event.target.value })} /></label>
              <label className={labelClass}>{t('catalogNameEn')}<input className={inputClass} value={codeForm.nameEn} onChange={(event) => setCodeForm({ ...codeForm, nameEn: event.target.value })} /></label>
              <label className={labelClass}>{t('catalogNameAr')}<input className={inputClass} value={codeForm.nameAr} onChange={(event) => setCodeForm({ ...codeForm, nameAr: event.target.value })} /></label>
              <label className={labelClass}>{t('catalogSource')}<input className={inputClass} value={codeForm.source} onChange={(event) => setCodeForm({ ...codeForm, source: event.target.value })} /></label>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={codeForm.isDemo} onChange={(event) => setCodeForm({ ...codeForm, isDemo: event.target.checked })} />
                {t('catalogDemo')}
              </label>
              <p className="text-xs text-slate-500">{t('catalogDemoNotice')}</p>
              <Button onClick={submitWasteCode} disabled={createCode.isPending}>{t('catalogCreate')}</Button>
            </div>
          </Card>
          <Card title={t('catalogCreateRule')}>
            <div className="grid gap-3">
              <label className={labelClass}>{t('catalogCode')}<input className={inputClass} value={ruleForm.code} onChange={(event) => setRuleForm({ ...ruleForm, code: event.target.value })} /></label>
              <label className={labelClass}>{t('catalogNameFr')}<input className={inputClass} value={ruleForm.nameFr} onChange={(event) => setRuleForm({ ...ruleForm, nameFr: event.target.value })} /></label>
              <label className={labelClass}>{t('catalogRuleScope')}
                <select className={inputClass} value={ruleForm.scope} onChange={(event) => setRuleForm({ ...ruleForm, scope: event.target.value })}>
                  <option value="GLOBAL">GLOBAL</option>
                  <option value="CATEGORY">CATEGORY</option>
                  <option value="SUBCATEGORY">SUBCATEGORY</option>
                  <option value="WASTE_CODE">WASTE_CODE</option>
                  <option value="TREATMENT_METHOD">TREATMENT_METHOD</option>
                </select>
              </label>
              <label className={labelClass}>{t('catalogRuleConfig')}<textarea className={inputClass} rows={3} value={ruleForm.ruleConfig} onChange={(event) => setRuleForm({ ...ruleForm, ruleConfig: event.target.value })} /></label>
              <label className={labelClass}>{t('catalogSource')}<input className={inputClass} value={ruleForm.source} onChange={(event) => setRuleForm({ ...ruleForm, source: event.target.value })} /></label>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={ruleForm.isDemo} onChange={(event) => setRuleForm({ ...ruleForm, isDemo: event.target.checked })} />
                {t('catalogDemo')}
              </label>
              <Button onClick={submitRule} disabled={createRuleMutation.isPending}>{t('catalogCreate')}</Button>
            </div>
          </Card>
        </div>
      ) : null}

      <Card>
        <div className="mb-4 flex flex-wrap items-end gap-4">
          <label className={`${labelClass} min-w-64 flex-1`}>{t('catalogSearch')}
            <input className={inputClass} value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={includeDemo} onChange={(event) => setIncludeDemo(event.target.checked)} />
            {t('catalogIncludeDemo')}
          </label>
        </div>
        {wasteCodes.isPending || rules.isPending ? <LoadingState /> : null}
        {wasteCodes.isError || rules.isError ? <ErrorState message={t('catalogError')} /> : null}
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <h3 className="mb-3 text-sm font-semibold text-slate-800">{t('catalog')}</h3>
            {wasteCodes.data?.items.length === 0 ? <EmptyState message={t('catalogNoWasteCodes')} /> : null}
            <div className="space-y-2">
              {wasteCodes.data?.items.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 p-3 text-sm">
                  <div>
                    <div className="font-mono font-semibold text-slate-900">{item.code}</div>
                    <div className="text-slate-600">{item.nameFr}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <StatusBadge status={item.status} />
                    {item.isDemo ? <span className="rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-700">{t('catalogDemo')}</span> : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold text-slate-800">{t('catalogRulesTitle')}</h3>
            {rules.data?.items.length === 0 ? <EmptyState message={t('catalogNoRules')} /> : null}
            <div className="space-y-2">
              {rules.data?.items.map((rule) => (
                <div key={rule.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 p-3 text-sm">
                  <div>
                    <div className="font-mono font-semibold text-slate-900">{rule.code}</div>
                    <div className="text-slate-600">{rule.nameFr}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{t('catalogRuleVersion')} {rule.version}</span>
                    <StatusBadge status={rule.isActive ? 'ACTIVE' : 'DEPRECATED'} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>
    </>
  );
}
