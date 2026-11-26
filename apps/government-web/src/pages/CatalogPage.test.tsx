import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CatalogPage } from './CatalogPage';
import '../lib/i18n';

vi.mock('../lib/api', () => ({
  fetchMe: vi.fn().mockResolvedValue({
    user: { id: '1', email: 'admin@demo.waste.tn', firstName: 'Admin', lastName: 'User', locale: 'fr' },
    memberships: [],
    governmentRoles: [{ role: 'GOVERNMENT_ADMIN', nationalAccess: true, scopes: [] }],
    activeOrganizationId: null,
    permissions: ['catalog:read', 'catalog:manage'],
    nationalAccess: true,
  }),
  fetchWasteCodes: vi.fn().mockResolvedValue({
    items: [
      {
        id: 'code-1',
        code: 'CAT-TEST',
        nameFr: 'Déchet de test',
        nameEn: 'Test waste',
        nameAr: 'نفاية',
        status: 'ACTIVE',
        isDemo: true,
        source: 'DEMO',
        subcategoryId: null,
      },
    ],
    total: 1,
    page: 1,
    pageSize: 100,
  }),
  fetchCatalogRules: vi.fn().mockResolvedValue({
    items: [
      {
        id: 'rule-1',
        code: 'RULE-TEST',
        version: 1,
        nameFr: 'Règle de test',
        scope: 'GLOBAL',
        targetId: null,
        ruleConfig: { maxQuantityKg: 1000 },
        effectiveFrom: '2026-01-01T00:00:00.000Z',
        effectiveTo: null,
        isActive: true,
        isDemo: true,
        source: 'DEMO',
      },
    ],
    total: 1,
    page: 1,
    pageSize: 100,
  }),
  createWasteCode: vi.fn(),
  createCatalogRule: vi.fn(),
}));

describe('CatalogPage', () => {
  it('shows catalog entries and versioned rules for administrators', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <CatalogPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('CAT-TEST')).toBeInTheDocument();
    expect(await screen.findByText('RULE-TEST')).toBeInTheDocument();
    expect(screen.getByText(/Nouveau code déchet/)).toBeInTheDocument();
  });
});
