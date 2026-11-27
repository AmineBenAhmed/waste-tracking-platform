import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Dashboard } from './Dashboard';
import '../lib/i18n';

vi.mock('../lib/api', () => ({
  fetchHealth: vi.fn().mockResolvedValue({ status: 'ok', database: 'up', redis: 'up', timestamp: '2026-01-01T00:00:00.000Z' }),
  fetchMe: vi.fn().mockResolvedValue({ permissions: [] }),
  fetchReportOverview: vi.fn(),
}));

describe('Dashboard', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.clear();
  });

  it('shows system health indicators', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Dashboard />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('État du système')).toBeInTheDocument();
    expect((await screen.findAllByText('OK')).length).toBeGreaterThan(0);
  });
});
