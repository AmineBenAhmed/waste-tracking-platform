import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Dashboard } from './Dashboard';
import '../lib/i18n';

vi.mock('../lib/api', () => ({
  fetchHealth: vi.fn().mockResolvedValue({ status: 'ok', database: 'up', redis: 'up', timestamp: '2026-01-01T00:00:00.000Z' }),
  fetchMe: vi.fn().mockResolvedValue({ permissions: ['report:read'] }),
  fetchReportOverview: vi.fn().mockResolvedValue({
    generatedAt: '2026-01-01T00:00:00.000Z',
    scope: 'NATIONAL',
    includeDemo: false,
    totals: { manifests: 12, closedManifests: 8, inspections: 4, openFindings: 1 },
    manifestsByStatus: [{ key: 'CLOSED', count: 8 }],
    wasteByCode: [{ key: 'EWC-01', count: 12 }],
    quantitiesByUnit: [],
    inspectionsByStatus: [],
    findingsBySeverity: [],
    coverage: { totalRecords: 12, validatedRecords: 8, excludedDemoRecords: 2 },
  }),
}));

describe('Government Dashboard', () => {
  it('displays system health and national report indicators', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Dashboard />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('État du système')).toBeInTheDocument();
    expect(await screen.findByText('Rapports et statistiques')).toBeInTheDocument();
    expect(await screen.findByText('12')).toBeInTheDocument();
    expect(screen.getByText(/La couverture indique/)).toBeInTheDocument();
  });
});
