import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { exportReport } from '../lib/api';
import { ReportsPage } from './ReportsPage';
import '../lib/i18n';

vi.mock('../lib/api', () => ({
  exportReport: vi.fn().mockResolvedValue({ content: 'reference,status\nDEMO-0001,CLOSED', truncated: false }),
  fetchMe: vi.fn().mockResolvedValue({ permissions: ['report:read'] }),
  fetchReportCoverage: vi.fn().mockResolvedValue({
    totalRecords: 10,
    validatedRecords: 7,
    excludedDemoRecords: 3,
    generatedAt: '2026-01-01T00:00:00.000Z',
    scope: 'NATIONAL',
    includeDemo: false,
    demoRecords: 3,
  }),
  fetchReportOverview: vi.fn().mockResolvedValue({
    generatedAt: '2026-01-01T00:00:00.000Z',
    scope: 'NATIONAL',
    includeDemo: false,
    totals: { manifests: 10, closedManifests: 7, inspections: 2 },
    manifestsByStatus: [{ key: 'CLOSED', count: 7 }],
    wasteByCode: [{ key: 'EWC-01', count: 10 }],
    quantitiesByUnit: [],
    inspectionsByStatus: [],
    findingsBySeverity: [],
    coverage: { totalRecords: 10, validatedRecords: 7, excludedDemoRecords: 3 },
  }),
}));

describe('ReportsPage', () => {
  beforeAll(() => {
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn().mockReturnValue('blob:test') });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  });

  it('displays coverage and exports with demo exclusion by default', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ReportsPage />
      </QueryClientProvider>,
    );

    expect((await screen.findAllByRole('heading', { name: 'Rapports et statistiques' })).length).toBe(2);
    expect(screen.getAllByText('7').length).toBeGreaterThan(0);
    expect(screen.getByText(/La couverture indique/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Exporter CSV' }));
    await waitFor(() => expect(exportReport).toHaveBeenCalledWith({ format: 'csv', includeDemo: false }));
  });
});
