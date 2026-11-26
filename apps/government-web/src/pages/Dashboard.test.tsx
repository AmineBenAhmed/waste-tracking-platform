import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Dashboard } from './Dashboard';
import '../lib/i18n';

vi.mock('../lib/api', () => ({
  fetchHealth: vi.fn().mockResolvedValue({ status: 'ok', database: 'up', redis: 'up', timestamp: '2026-01-01T00:00:00.000Z' }),
}));

describe('Government Dashboard', () => {
  it('displays the system health section', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Dashboard />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('État du système')).toBeInTheDocument();
    expect(screen.getByText(/Couverture des données/)).toBeInTheDocument();
  });
});
