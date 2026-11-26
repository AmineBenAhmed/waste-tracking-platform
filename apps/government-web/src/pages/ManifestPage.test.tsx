import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ManifestPage } from './ManifestPage';
import '../lib/i18n';

vi.mock('../lib/api', () => {
  const manifest = {
    id: 'manifest-1',
    reference: 'MFT-TEST',
    status: 'DRAFT',
    version: 0,
    producerOrganizationId: 'org-1',
    producerEstablishmentId: 'establishment-1',
    wasteCodeId: 'waste-1',
    description: 'Déchet de test',
    quantity: '2.5',
    unitCode: 't',
    packagingInfo: null,
    collectionDate: null,
    transporterOrganizationId: null,
    transporterEstablishmentId: null,
    vehicleId: null,
    destinationFacilityId: null,
    expectedTreatmentMethodId: null,
    isDemo: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  return {
    fetchMe: vi.fn().mockResolvedValue({
      user: { id: 'user-1' },
      memberships: [],
      governmentRoles: [],
      activeOrganizationId: null,
      permissions: ['manifest:read'],
      nationalAccess: true,
    }),
    fetchManifests: vi.fn().mockResolvedValue({ items: [manifest], total: 1, page: 1, pageSize: 100 }),
    fetchManifest: vi.fn().mockResolvedValue(manifest),
    fetchManifestEvents: vi.fn().mockResolvedValue({
      items: [
        {
          id: 'event-1',
          manifestId: 'manifest-1',
          eventType: 'ManifestCreated',
          previousStatus: null,
          newStatus: 'DRAFT',
          actorId: 'user-1',
          organizationId: 'org-1',
          metadata: {},
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      total: 1,
    }),
    fetchWasteCodes: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 100 }),
    fetchEstablishments: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 100 }),
    createManifest: vi.fn(),
    executeManifestAction: vi.fn(),
  };
});

describe('ManifestPage', () => {
  it('shows manifests and opens the event timeline', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ManifestPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('MFT-TEST')).toBeInTheDocument();
    expect(screen.getByText('Déchet de test')).toBeInTheDocument();
    fireEvent.click(screen.getByText('MFT-TEST'));
    expect(await screen.findByText('ManifestCreated')).toBeInTheDocument();
  });
});
