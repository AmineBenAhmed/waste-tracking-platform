import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Card, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@wtp/ui';
import { fetchWasteCodes } from '../lib/api';

export function CatalogPage() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const wasteCodes = useQuery({
    queryKey: ['catalog', 'waste-codes', search],
    queryFn: () => fetchWasteCodes({ search: search || undefined, pageSize: 100 }),
  });

  return (
    <>
      <PageHeader title={t('wasteCatalog')} description={t('catalogDescription')} />
      <Card>
        <p className="mb-4 text-sm text-slate-500">{t('catalogReadOnlyNotice')}</p>
        <label className="mb-5 block text-sm font-medium text-slate-700">
          {t('catalogSearch')}
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        {wasteCodes.isPending ? <LoadingState /> : null}
        {wasteCodes.isError ? <ErrorState message={t('catalogError')} /> : null}
        {wasteCodes.data?.items.length === 0 ? <EmptyState message={t('catalogNoWasteCodes')} /> : null}
        <div className="space-y-3">
          {wasteCodes.data?.items.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 p-3">
              <div>
                <div className="font-mono text-sm font-semibold text-slate-900">{item.code}</div>
                <div className="text-sm text-slate-600">{item.nameFr}</div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <StatusBadge status={item.status} />
                {item.isDemo ? <span className="rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-700">{t('catalogDemo')}</span> : null}
                <span>{t('catalogSource')}: {item.source}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
