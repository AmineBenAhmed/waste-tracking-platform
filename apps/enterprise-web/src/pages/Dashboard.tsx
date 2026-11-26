import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Card, ErrorState, LoadingState, PageHeader, StatusBadge } from '@wtp/ui';
import { fetchHealth } from '../lib/api';

export function Dashboard() {
  const { t } = useTranslation();
  const health = useQuery({ queryKey: ['health'], queryFn: fetchHealth });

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
    </>
  );
}
