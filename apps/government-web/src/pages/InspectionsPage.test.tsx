import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { executeInspectionAction } from '../lib/api';
import { InspectionsPage } from './InspectionsPage';
import '../lib/i18n';

vi.mock('../lib/api', () => {
  const empty = { items: [], total: 0, page: 1, pageSize: 100 };
  return {
  createInspection: vi.fn().mockResolvedValue({}),
  executeInspectionAction: vi.fn().mockResolvedValue({}),
  fetchInspections: vi.fn().mockResolvedValue({
    ...empty,
    items: [{
      id: 'inspection-1',
      reference: 'INS-2026-0001',
      inspectorId: 'user-1',
      organizationId: 'org-1',
      manifestId: null,
      facilityId: null,
      status: 'SCHEDULED',
      scheduledAt: null,
      completedAt: null,
      summary: 'DEMO inspection',
      version: 2,
      isDemo: false,
      createdAt: '2026-02-05T08:00:00.000Z',
      updatedAt: '2026-02-05T08:00:00.000Z',
    }],
    total: 1,
  }),
  fetchManifests: vi.fn().mockResolvedValue(empty),
  fetchMe: vi.fn().mockResolvedValue({
    user: { id: 'user-1' },
    memberships: [],
    governmentRoles: [],
    activeOrganizationId: null,
    permissions: ['inspection:read', 'inspection:manage'],
    nationalAccess: true,
  }),
  fetchOrganizations: vi.fn().mockResolvedValue({ ...empty, items: [{ id: 'org-1', legalName: 'DEMO Producer' }], total: 1 }),
  fetchTreatmentFacilities: vi.fn().mockResolvedValue(empty),
  };
});

describe('InspectionsPage', () => {
  it('displays scoped inspections and executes versioned actions', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <InspectionsPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('INS-2026-0001')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Inspections'), { target: { value: 'inspection-1' } });
    fireEvent.change(screen.getByLabelText('Action d’inspection'), { target: { value: 'start' } });
    fireEvent.click(screen.getByText('Exécuter'));

    await waitFor(() => expect(executeInspectionAction).toHaveBeenCalledWith(
      'inspection-1',
      'start',
      { version: 2, metadata: { notes: 'start inspection' } },
      expect.any(String),
    ));
  });
});
