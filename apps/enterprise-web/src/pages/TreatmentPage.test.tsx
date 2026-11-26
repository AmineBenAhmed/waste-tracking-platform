import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { executeManifestAction } from '../lib/api';
import { TreatmentPage } from './TreatmentPage';
import '../lib/i18n';

vi.mock('../lib/api', () => {
  const empty = { items: [], total: 0, page: 1, pageSize: 100 };
  return {
    executeManifestAction: vi.fn().mockResolvedValue({}),
    fetchFinalDestinations: vi.fn().mockResolvedValue(empty),
    fetchManifests: vi.fn().mockResolvedValue({
      ...empty,
      items: [{
        id: 'manifest-1',
        reference: 'TREAT-REF',
        status: 'IN_TRANSIT',
        version: 3,
        quantity: '2',
        unitCode: 'kg',
      }],
      total: 1,
    }),
    fetchMe: vi.fn().mockResolvedValue({
      user: { id: 'user-1' },
      memberships: [],
      governmentRoles: [],
      activeOrganizationId: null,
      permissions: ['treatment:read', 'treatment:manage', 'manifest:read'],
      nationalAccess: true,
    }),
    fetchReceptions: vi.fn().mockResolvedValue(empty),
    fetchTreatmentCertificates: vi.fn().mockResolvedValue(empty),
    fetchTreatmentEvents: vi.fn().mockResolvedValue({
      ...empty,
      items: [{
        id: 'event-1',
        manifestId: 'manifest-1',
        manifestReference: 'TREAT-REF',
        eventType: 'TreatmentStarted',
        previousStatus: 'RECEIVED',
        newStatus: 'TREATMENT_IN_PROGRESS',
        organizationId: 'org-1',
        metadata: {},
        createdAt: '2026-02-01T00:00:00.000Z',
      }],
      total: 1,
    }),
    fetchTreatmentFacilities: vi.fn().mockResolvedValue({
      ...empty,
      items: [{
        id: 'facility-1',
        organizationId: 'org-1',
        establishmentId: 'establishment-1',
        facilityType: 'Incinérateur',
        processingCapacity: null,
        capacityUnitCode: null,
        operatingStatus: 'ACTIVE',
        isDemo: false,
      }],
      total: 1,
    }),
    fetchTreatmentMethods: vi.fn().mockResolvedValue({
      ...empty,
      items: [{
        id: 'method-1',
        code: 'RECYCLING',
        nameFr: 'Recyclage',
        nameEn: 'Recycling',
        nameAr: 'إعادة تدوير',
        category: 'RECYCLING',
        isActive: true,
        isDemo: false,
      }],
      total: 1,
    }),
    fetchTreatmentOperations: vi.fn().mockResolvedValue({
      ...empty,
      items: [{
        id: 'operation-1',
        manifestId: 'manifest-1',
        facilityId: 'facility-1',
        receptionId: null,
        methodId: 'method-1',
        treatmentDate: '2026-02-01T00:00:00.000Z',
        processedQuantity: '1.5',
        unitCode: 't',
        residualQuantity: null,
        residualUnitCode: null,
        status: 'COMPLETED',
        evidenceDocumentIds: [],
      }],
      total: 1,
    }),
  };
});

describe('TreatmentPage', () => {
  it('shows treatment records and executes reception with the current manifest version', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <TreatmentPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Incinérateur')).toBeInTheDocument();
    expect(screen.getByText('TreatmentStarted — TREAT-REF')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Bordereau'), { target: { value: 'manifest-1' } });
    fireEvent.change(screen.getByLabelText('Quantité reçue'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Quantité acceptée'), { target: { value: '1.8' } });
    fireEvent.click(screen.getByText('Exécuter'));

    await waitFor(() => expect(executeManifestAction).toHaveBeenCalledWith(
      'manifest-1',
      'receive',
      {
        version: 3,
        metadata: { receivedQuantity: '2', acceptedQuantity: '1.8', rejectedQuantity: '0', unitCode: 'kg', notes: '' },
        idempotencyKey: expect.stringContaining('treatment-'),
      },
      expect.stringContaining('treatment-'),
    ));
  });

  it('executes treatment actions with a selected method and manifest unit', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <TreatmentPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Incinérateur')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Bordereau'), { target: { value: 'manifest-1' } });
    fireEvent.change(screen.getByLabelText('Action de traitement'), { target: { value: 'startTreatment' } });
    fireEvent.change(screen.getByLabelText('Méthode (ID)'), { target: { value: 'method-1' } });
    fireEvent.click(screen.getByText('Exécuter'));
    await waitFor(() => expect(executeManifestAction).toHaveBeenCalledWith(
      'manifest-1',
      'startTreatment',
      { version: 3, metadata: { methodId: 'method-1' }, idempotencyKey: expect.stringContaining('treatment-') },
      expect.stringContaining('treatment-'),
    ));

    fireEvent.change(screen.getByLabelText('Action de traitement'), { target: { value: 'completeTreatment' } });
    fireEvent.change(screen.getByLabelText('Quantité traitée'), { target: { value: '1.5' } });
    fireEvent.change(screen.getByLabelText('Destination finale'), { target: { value: 'Centre de valorisation' } });
    fireEvent.change(screen.getByLabelText('Type de destination'), { target: { value: 'MATERIAL_RECOVERY' } });
    fireEvent.change(screen.getByLabelText('Adresse'), { target: { value: '4 Route Test' } });
    fireEvent.click(screen.getByText('Exécuter'));
    await waitFor(() => expect(executeManifestAction).toHaveBeenCalledWith(
      'manifest-1',
      'completeTreatment',
      {
        version: 3,
        metadata: {
          processedQuantity: '1.5',
          destinationName: 'Centre de valorisation',
          destinationType: 'MATERIAL_RECOVERY',
          address: '4 Route Test',
          notes: '',
        },
        idempotencyKey: expect.stringContaining('treatment-'),
      },
      expect.stringContaining('treatment-'),
    ));
  });

  it('hides the action form in oversight mode', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <TreatmentPage mode="oversight" />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Incinérateur')).toBeInTheDocument();
    expect(screen.queryByText('Exécuter')).not.toBeInTheDocument();
  });
});
