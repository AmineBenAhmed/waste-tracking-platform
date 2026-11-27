import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Card, ErrorState, LoadingState, PageHeader, StatusBadge } from '@wtp/ui';
import { fetchHealth, fetchMe, fetchReportOverview } from '../lib/api';

export function Dashboard() {
  const { t } = useTranslation();
  const health = useQuery({ queryKey: ['health'], queryFn: fetchHealth });
  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe });
  const canRead = me.data?.permissions.includes('report:read') ?? false;
  const overview = useQuery({ queryKey: ['report-overview'], queryFn: () => fetchReportOverview(), enabled: canRead });

  return (
    <>
      <PageHeader title={t('dashboard')} description="Enterprise operations overview" />
      <Card title={t('health')}>
        {health.isPending ? <LoadingState /> : null}
        {health.isError ? <ErrorState message={health.error instanceof Error ? health.error.message : 'Request failed'} /> : null}
        {health.data ? (
          <dl className="grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-xs uppercase text-slate-500">API</dt>
              <dd className="mt-1"><StatusBadge status={health.data.status.toUpperCase()} /></dd>
            </div>
            <div>
              <dt className="text-xs uppercase text-slate-500">PostgreSQL</dt>
              <dd className="mt-1"><StatusBadge status={health.data.database.toUpperCase()} /></dd>
            </div>
            <div>
              <dt className="text-xs uppercase text-slate-500">Redis</dt>
              <dd className="mt-1"><StatusBadge status={health.data.redis.toUpperCase()} /></dd>
            </div>
          </dl>
        ) : null}
      </Card>

      {canRead && (
        <Card title={t('reports')}>
          <p className="mt-1 text-sm text-slate-600">{t('reportDescription')}</p>
          {overview.isPending ? <LoadingState /> : null}
          {overview.isError ? <ErrorState message={t('reportError')} /> : null}
          {overview.data ? (
            <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div><dt className="text-xs uppercase text-slate-500">{t('reportTotalManifests')}</dt><dd className="mt-1 text-lg font-semibold">{overview.data.totals.manifests}</dd></div>
              <div><dt className="text-xs uppercase text-slate-500">{t('reportTotalClosedManifests')}</dt><dd className="mt-1 text-lg font-semibold">{overview.data.totals.closedManifests}</dd></div>
              <div><dt className="text-xs uppercase text-slate-500">{t('reportTotalInspections')}</dt><dd className="mt-1 text-lg font-semibold">{overview.data.totals.inspections}</dd></div>
              <div><dt className="text-xs uppercase text-slate-500">{t('reportTotalOpenFindings')}</dt><dd className="mt-1 text-lg font-semibold">{overview.data.totals.openFindings}</dd></div>
            </dl>
          ) : null}
          <p className="mt-4 text-xs text-slate-500">{t('coverageNote')}</p>
        </Card>
      )}
    </>
  );
}
