import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { executeFindingAction } from '../lib/api';
import { FindingsPage } from './FindingsPage';
import '../lib/i18n';

vi.mock('../lib/api', () => {
  const empty = { items: [], total: 0, page: 1, pageSize: 100 };
  return {
  createCorrectiveAction: vi.fn().mockResolvedValue({}),
  createFinding: vi.fn().mockResolvedValue({}),
  executeCorrectiveAction: vi.fn().mockResolvedValue({}),
  executeFindingAction: vi.fn().mockResolvedValue({}),
  fetchCorrectiveActions: vi.fn().mockResolvedValue(empty),
  fetchFindings: vi.fn().mockResolvedValue({
    ...empty,
    items: [{
      id: 'finding-1',
      reportId: 'inspection-1',
      category: 'DOCUMENTATION',
      severity: 'MINOR',
      description: 'Missing attachment',
      ruleReference: null,
      status: 'OPEN',
      version: 1,
      isDemo: false,
      createdAt: '2026-02-05T08:00:00.000Z',
      updatedAt: '2026-02-05T08:00:00.000Z',
    }],
    total: 1,
  }),
  fetchInspectionFindingCategories: vi.fn().mockResolvedValue({
    items: [{ id: 'category-1', code: 'DOCUMENTATION', nameFr: 'Documentation', nameEn: 'Documentation', nameAr: 'التوثيق', description: null, isDemo: false }],
    total: 1,
  }),
  fetchInspections: vi.fn().mockResolvedValue(empty),
  fetchMe: vi.fn().mockResolvedValue({
    user: { id: 'user-1' },
    memberships: [],
    governmentRoles: [],
    activeOrganizationId: null,
    permissions: ['inspection:read', 'inspection:manage'],
    nationalAccess: true,
  }),
  };
});

describe('FindingsPage', () => {
  it('displays findings and executes versioned finding actions', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <FindingsPage />
      </QueryClientProvider>,
    );

    expect((await screen.findAllByText('Documentation — Mineure')).at(-1)).toBeInTheDocument();
    fireEvent.change(screen.getAllByLabelText('Non-conformités')[0]!, { target: { value: 'finding-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Action de non-conformité' }));

    await waitFor(() => expect(executeFindingAction).toHaveBeenCalledWith(
      'finding-1',
      'acknowledge',
      { version: 1, metadata: { notes: 'acknowledge finding' } },
      expect.any(String),
    ));
  });
});
