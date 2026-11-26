import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CatalogPage } from './CatalogPage';
import '../lib/i18n';

vi.mock('../lib/api', () => ({
  fetchWasteCodes: vi.fn().mockResolvedValue({
    items: [
      {
        id: 'code-1',
        code: 'CAT-TEST',
        nameFr: 'Déchet de test',
        nameEn: 'Test waste',
        nameAr: 'نفاية',
        status: 'ACTIVE',
        isDemo: false,
        source: 'TEST_AUTHORITY',
        subcategoryId: null,
      },
    ],
    total: 1,
    page: 1,
    pageSize: 100,
  }),
}));

describe('CatalogPage', () => {
  it('shows the read-only catalog from the shared API client', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <CatalogPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('CAT-TEST')).toBeInTheDocument();
    expect(screen.getByText('Déchet de test')).toBeInTheDocument();
  });
});
