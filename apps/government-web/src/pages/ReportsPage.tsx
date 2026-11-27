import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Card, EmptyState, ErrorState, LoadingState, PageHeader } from '@wtp/ui';
import type { DashboardOverview } from '@wtp/shared-types';
import { exportReport, fetchMe, fetchReportCoverage, fetchReportOverview } from '../lib/api';

export function ReportsPage() {
  const { t } = useTranslation();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [includeDemo, setIncludeDemo] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe });
  const canRead = me.data?.permissions.includes('report:read') ?? false;
  const query = {
    ...(from ? { from: new Date(from).toISOString() } : {}),
    ...(to ? { to: new Date(to).toISOString() } : {}),
    includeDemo,
  };
  const overview = useQuery({
    queryKey: ['report-overview', query],
    queryFn: () => fetchReportOverview(query),
    enabled: canRead,
  });
  const coverage = useQuery({
    queryKey: ['report-coverage', query],
    queryFn: () => fetchReportCoverage(query),
    enabled: canRead,
  });
  const exportMutation = useMutation({
    mutationFn: () => exportReport({ ...query, format: 'csv' }),
    onSuccess: (result) => {
      setTruncated(result.truncated);
      const url = URL.createObjectURL(new Blob([result.content], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `waste-report-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    },
  });

  if (me.isLoading) return <LoadingState />;
  if (!canRead) return <ErrorState message={t('reportForbidden')} />;
  if (overview.isLoading || coverage.isLoading) return <LoadingState />;
  if (overview.error || coverage.error || exportMutation.error) return <ErrorState message={t('reportError')} />;
  if (!overview.data || !coverage.data) return <EmptyState message={t('reportNoData')} />;

  const data: DashboardOverview = overview.data;
  const totals = Object.entries(data.totals);

  return (
    <>
      <PageHeader title={t('reports')} description={t('reportDescription')} />
      <Card>
        <div className="grid gap-3 md:grid-cols-4">
          <input aria-label={t('reportFrom')} className="rounded border p-2" type="datetime-local" value={from} onChange={(event) => setFrom(event.target.value)} />
          <input aria-label={t('reportTo')} className="rounded border p-2" type="datetime-local" value={to} onChange={(event) => setTo(event.target.value)} />
          <label className="flex items-center gap-2 text-sm">
            <input aria-label={t('reportIncludeDemo')} type="checkbox" checked={includeDemo} onChange={(event) => setIncludeDemo(event.target.checked)} />
            {t('reportIncludeDemo')}
          </label>
          <Button disabled={exportMutation.isPending} onClick={() => exportMutation.mutate()}>{t('reportExport')}</Button>
        </div>
      </Card>

      {includeDemo && <p className="mt-3 text-sm font-medium text-amber-700">{t('reportDemoNotice')}</p>}
      {truncated && <p className="mt-3 text-sm font-medium text-amber-700">{t('reportTruncated')}</p>}

      <Card title={t('reports')}>
        <dl className="mt-2 grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {totals.map(([key, value]) => (
            <div key={key}>
              <dt className="text-xs uppercase text-slate-500">{t(`reportTotal${key.charAt(0).toUpperCase()}${key.slice(1)}`)}</dt>
              <dd className="mt-1 text-lg font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card title={t('coverage')}>
        <dl className="mt-2 grid gap-4 sm:grid-cols-3">
          <div><dt className="text-xs uppercase text-slate-500">{t('reportTotalRecords')}</dt><dd className="mt-1 text-lg font-semibold">{coverage.data.totalRecords}</dd></div>
          <div><dt className="text-xs uppercase text-slate-500">{t('reportValidatedRecords')}</dt><dd className="mt-1 text-lg font-semibold">{coverage.data.validatedRecords}</dd></div>
          <div><dt className="text-xs uppercase text-slate-500">{t('reportExcludedDemo')}</dt><dd className="mt-1 text-lg font-semibold">{coverage.data.excludedDemoRecords}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-slate-500">{t('coverageNote')}</p>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title={t('reportManifestsByStatus')}>
          {data.manifestsByStatus.map((item) => <p key={item.key} className="text-sm">{item.key}: {item.count}</p>)}
        </Card>
        <Card title={t('reportWasteByCode')}>
          {data.wasteByCode.map((item) => <p key={item.key} className="text-sm">{item.key}: {item.count}</p>)}
        </Card>
      </div>
    </>
  );
}
