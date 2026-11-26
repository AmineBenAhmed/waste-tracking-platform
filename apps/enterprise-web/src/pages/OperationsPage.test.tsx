import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { executeCollectionAction } from '../lib/api';
import { OperationsPage } from './OperationsPage';
import '../lib/i18n';

vi.mock('../lib/api', () => {
  const empty = { items: [], total: 0, page: 1, pageSize: 100 };
  return {
    assignCollection: vi.fn().mockResolvedValue({}),
    createCollectionPlan: vi.fn().mockResolvedValue({}),
    createGpsLocation: vi.fn().mockResolvedValue({}),
    createIncident: vi.fn().mockResolvedValue({}),
    executeCollectionAction: vi.fn().mockResolvedValue({}),
    executeIncidentAction: vi.fn().mockResolvedValue({}),
    executeTransportAction: vi.fn().mockResolvedValue({}),
    fetchCollectionPlans: vi.fn().mockResolvedValue({
      ...empty,
      items: [{
        id: 'plan-1',
        manifestId: null,
        organizationId: 'org-1',
        establishmentId: 'establishment-1',
        status: 'ASSIGNED',
        scheduledAt: '2026-02-01T08:00:00.000Z',
        confirmedAt: null,
        location: 'Tunis',
        notes: null,
        version: 1,
        isDemo: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }],
      total: 1,
    }),
    fetchDrivers: vi.fn().mockResolvedValue(empty),
    fetchEstablishments: vi.fn().mockResolvedValue(empty),
    fetchGpsLocations: vi.fn().mockResolvedValue(empty),
    fetchIncidents: vi.fn().mockResolvedValue(empty),
    fetchMe: vi.fn().mockResolvedValue({
      user: { id: 'user-1' },
      memberships: [],
      governmentRoles: [],
      activeOrganizationId: null,
      permissions: ['collection:read', 'collection:manage', 'transport:read', 'transport:manage', 'driver:read', 'incident:read', 'incident:manage'],
      nationalAccess: true,
    }),
    fetchTransportAssignments: vi.fn().mockResolvedValue({
      ...empty,
      items: [{
        id: 'transport-1',
        manifestId: 'manifest-1',
        transporterOrganizationId: 'org-2',
        driverId: 'driver-1',
        vehicleId: 'vehicle-1',
        status: 'ASSIGNED',
        departureAt: null,
        arrivalAt: null,
        departureLatitude: null,
        departureLongitude: null,
        arrivalLatitude: null,
        arrivalLongitude: null,
        deliveredQuantity: null,
        version: 0,
        isDemo: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }],
      total: 1,
    }),
    fetchVehicles: vi.fn().mockResolvedValue(empty),
  };
});

describe('OperationsPage', () => {
  it('shows collection records and executes actions with the current version', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <OperationsPage />
      </QueryClientProvider>,
    );

    expect((await screen.findAllByText('Tunis')).length).toBeGreaterThan(0);
    expect(screen.queryByText('transport-1')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Démarrer'));
    await waitFor(() => expect(executeCollectionAction).toHaveBeenCalledWith(
      'plan-1',
      'start',
      { version: 1, metadata: {} },
      expect.stringContaining('start-'),
    ));
  });

  it('shows transport records on the transport section', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <OperationsPage section="transport" />
      </QueryClientProvider>,
    );

    expect((await screen.findAllByText('transport-1')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Tunis')).not.toBeInTheDocument();
  });
});
