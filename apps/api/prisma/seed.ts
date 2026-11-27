import { PrismaPg } from '@prisma/adapter-pg';
import argon2 from 'argon2';
import { PrismaClient, type ManifestEventType, type ManifestStatus } from '../src/generated/prisma/client';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required for DEMO seed');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

const demoPassword = 'DemoPass123!';

const transitions: Array<{
  fromStatus: ManifestStatus | null;
  toStatus: ManifestStatus;
  action: string;
  requiredPermission: string;
  requiredRelationship: string;
  eventType: ManifestEventType;
}> = [
  { fromStatus: 'DRAFT', toStatus: 'DRAFT', action: 'create', requiredPermission: 'manifest:create', requiredRelationship: 'PRODUCER_MEMBER', eventType: 'ManifestCreated' },
  { fromStatus: 'DRAFT', toStatus: 'SUBMITTED', action: 'submit', requiredPermission: 'manifest:submit', requiredRelationship: 'PRODUCER_MEMBER', eventType: 'ManifestSubmitted' },
  { fromStatus: 'SUBMITTED', toStatus: 'PRODUCER_CONFIRMED', action: 'confirm', requiredPermission: 'manifest:confirm', requiredRelationship: 'PRODUCER_MEMBER', eventType: 'ProducerConfirmed' },
  { fromStatus: 'PRODUCER_CONFIRMED', toStatus: 'TRANSPORTER_ASSIGNED', action: 'assignTransporter', requiredPermission: 'manifest:assign-transporter', requiredRelationship: 'PRODUCER_MEMBER', eventType: 'TransporterAssigned' },
  { fromStatus: 'TRANSPORTER_ASSIGNED', toStatus: 'COLLECTED', action: 'collect', requiredPermission: 'manifest:collect', requiredRelationship: 'TRANSPORT_MEMBER', eventType: 'WasteCollected' },
  { fromStatus: 'COLLECTED', toStatus: 'IN_TRANSIT', action: 'depart', requiredPermission: 'manifest:collect', requiredRelationship: 'TRANSPORT_MEMBER', eventType: 'TransportDeparted' },
  { fromStatus: 'IN_TRANSIT', toStatus: 'RECEIVED', action: 'receive', requiredPermission: 'manifest:receive', requiredRelationship: 'FACILITY_MEMBER', eventType: 'WasteReceived' },
  { fromStatus: 'COLLECTED', toStatus: 'RECEIVED', action: 'receive', requiredPermission: 'manifest:receive', requiredRelationship: 'FACILITY_MEMBER', eventType: 'WasteReceived' },
  { fromStatus: 'IN_TRANSIT', toStatus: 'PARTIALLY_RECEIVED', action: 'partiallyReceive', requiredPermission: 'manifest:receive', requiredRelationship: 'FACILITY_MEMBER', eventType: 'PartialReceptionRecorded' },
  { fromStatus: 'COLLECTED', toStatus: 'PARTIALLY_RECEIVED', action: 'partiallyReceive', requiredPermission: 'manifest:receive', requiredRelationship: 'FACILITY_MEMBER', eventType: 'PartialReceptionRecorded' },
  { fromStatus: 'RECEIVED', toStatus: 'TREATMENT_IN_PROGRESS', action: 'startTreatment', requiredPermission: 'manifest:treat', requiredRelationship: 'FACILITY_MEMBER', eventType: 'TreatmentStarted' },
  { fromStatus: 'PARTIALLY_RECEIVED', toStatus: 'TREATMENT_IN_PROGRESS', action: 'startTreatment', requiredPermission: 'manifest:treat', requiredRelationship: 'FACILITY_MEMBER', eventType: 'TreatmentStarted' },
  { fromStatus: 'TREATMENT_IN_PROGRESS', toStatus: 'TREATMENT_COMPLETED', action: 'completeTreatment', requiredPermission: 'manifest:treat', requiredRelationship: 'FACILITY_MEMBER', eventType: 'TreatmentCompleted' },
  { fromStatus: 'TREATMENT_COMPLETED', toStatus: 'CLOSED', action: 'close', requiredPermission: 'manifest:close', requiredRelationship: 'FACILITY_OR_GOVERNMENT_MEMBER', eventType: 'ManifestClosed' },
  { fromStatus: 'IN_TRANSIT', toStatus: 'REJECTED', action: 'reject', requiredPermission: 'manifest:reject', requiredRelationship: 'FACILITY_OR_GOVERNMENT_MEMBER', eventType: 'WasteRejected' },
  { fromStatus: 'RECEIVED', toStatus: 'REJECTED', action: 'reject', requiredPermission: 'manifest:reject', requiredRelationship: 'FACILITY_OR_GOVERNMENT_MEMBER', eventType: 'WasteRejected' },
  { fromStatus: 'DRAFT', toStatus: 'CANCELLED', action: 'cancel', requiredPermission: 'manifest:cancel', requiredRelationship: 'PRODUCER_MEMBER', eventType: 'ManifestCancelled' },
  { fromStatus: 'SUBMITTED', toStatus: 'CANCELLED', action: 'cancel', requiredPermission: 'manifest:cancel', requiredRelationship: 'PRODUCER_MEMBER', eventType: 'ManifestCancelled' },
  { fromStatus: 'COLLECTED', toStatus: 'INCIDENT_REPORTED', action: 'reportIncident', requiredPermission: 'manifest:incident', requiredRelationship: 'TRANSPORT_MEMBER_OR_INSPECTOR', eventType: 'IncidentReported' },
  { fromStatus: 'IN_TRANSIT', toStatus: 'INCIDENT_REPORTED', action: 'reportIncident', requiredPermission: 'manifest:incident', requiredRelationship: 'TRANSPORT_MEMBER_OR_INSPECTOR', eventType: 'IncidentReported' },
  { fromStatus: 'REJECTED', toStatus: 'RETURNED', action: 'return', requiredPermission: 'manifest:return', requiredRelationship: 'TRANSPORT_MEMBER', eventType: 'WasteReturned' },
  { fromStatus: 'INCIDENT_REPORTED', toStatus: 'RETURNED', action: 'return', requiredPermission: 'manifest:return', requiredRelationship: 'TRANSPORT_MEMBER', eventType: 'WasteReturned' },
];

async function main(): Promise<void> {
  await prisma.$transaction(async (tx) => {
  const prisma = tx;
  await prisma.$executeRaw`SELECT set_config('app.maintenance', 'on', true)`;
  const passwordHash = await argon2.hash(demoPassword);

  const government = await prisma.organization.upsert({
    where: { registrationIdentifier: 'DEMO-GOV-001' },
    update: {},
    create: {
      legalName: 'DEMO — Ministry of Environment',
      registrationIdentifier: 'DEMO-GOV-001',
      type: 'GOVERNMENT',
      addressLine1: 'DEMO — Avenue de la République',
      city: 'Tunis',
      governorate: 'Tunis',
      delegation: 'Tunis Centre',
      responsibleName: 'DEMO — National Waste Directorate',
      approvalStatus: 'APPROVED',
      isDemo: true,
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: 'admin@demo.waste.tn' },
    update: {},
    create: {
      email: 'admin@demo.waste.tn',
      firstName: 'DEMO',
      lastName: 'Administrator',
      passwordHash,
      locale: 'fr',
      emailVerifiedAt: new Date(),
    },
  });

  const adminRoleCount = await prisma.governmentRoleAssignment.count({
    where: { userId: admin.id, role: 'SUPER_ADMIN' },
  });
  if (adminRoleCount === 0) {
    await prisma.governmentRoleAssignment.create({
      data: { userId: admin.id, role: 'SUPER_ADMIN', nationalAccess: true },
    });
  }

  const inspector = await prisma.user.upsert({
    where: { email: 'inspector@demo.waste.tn' },
    update: {},
    create: {
      email: 'inspector@demo.waste.tn',
      firstName: 'DEMO',
      lastName: 'Inspector',
      passwordHash,
      locale: 'fr',
      emailVerifiedAt: new Date(),
    },
  });

  const inspectorRoleCount = await prisma.governmentRoleAssignment.count({
    where: { userId: inspector.id, role: 'INSPECTOR' },
  });
  if (inspectorRoleCount === 0) {
    await prisma.governmentRoleAssignment.create({
      data: {
        userId: inspector.id,
        role: 'INSPECTOR',
        nationalAccess: false,
        scopes: {
          create: [{ governorate: 'Sfax', delegation: 'Sfax Ville' }],
        },
      },
    });
  }

  const producer = await prisma.organization.upsert({
    where: { registrationIdentifier: 'DEMO-PROD-001' },
    update: {},
    create: {
      legalName: 'DEMO — Sfax Industrial Producer',
      registrationIdentifier: 'DEMO-PROD-001',
      type: 'PRODUCER',
      addressLine1: 'DEMO — Zone Industrielle Sfax',
      city: 'Sfax',
      governorate: 'Sfax',
      delegation: 'Sfax Ville',
      responsibleName: 'DEMO — Production Manager',
      approvalStatus: 'APPROVED',
      isDemo: true,
    },
  });

  const transporter = await prisma.organization.upsert({
    where: { registrationIdentifier: 'DEMO-TRANS-001' },
    update: {},
    create: {
      legalName: 'DEMO — Tunis Transport Company',
      registrationIdentifier: 'DEMO-TRANS-001',
      type: 'TRANSPORTER',
      addressLine1: 'DEMO — Route de Tunis',
      city: 'Sousse',
      governorate: 'Sousse',
      delegation: 'Sousse Jawhara',
      responsibleName: 'DEMO — Transport Manager',
      approvalStatus: 'APPROVED',
      isDemo: true,
    },
  });

  const facilityOrganization = await prisma.organization.upsert({
    where: { registrationIdentifier: 'DEMO-FAC-001' },
    update: {},
    create: {
      legalName: 'DEMO — Tunis Treatment Facility',
      registrationIdentifier: 'DEMO-FAC-001',
      type: 'TREATMENT_FACILITY',
      addressLine1: 'DEMO — Route de la Récyclerie',
      city: 'Tunis',
      governorate: 'Tunis',
      delegation: 'La Marsa',
      responsibleName: 'DEMO — Facility Director',
      approvalStatus: 'APPROVED',
      isDemo: true,
    },
  });

  const producerUser = await prisma.user.upsert({
    where: { email: 'producer@demo.waste.tn' },
    update: {},
    create: {
      email: 'producer@demo.waste.tn',
      firstName: 'DEMO',
      lastName: 'Producer',
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });

  const transporterUser = await prisma.user.upsert({
    where: { email: 'transporter@demo.waste.tn' },
    update: {},
    create: {
      email: 'transporter@demo.waste.tn',
      firstName: 'DEMO',
      lastName: 'Transporter',
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });

  const facilityUser = await prisma.user.upsert({
    where: { email: 'facility@demo.waste.tn' },
    update: {},
    create: {
      email: 'facility@demo.waste.tn',
      firstName: 'DEMO',
      lastName: 'Facility Operator',
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });

  const driverUser = await prisma.user.upsert({
    where: { email: 'driver@demo.waste.tn' },
    update: {},
    create: {
      email: 'driver@demo.waste.tn',
      firstName: 'DEMO',
      lastName: 'Driver',
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });

  for (const [user, organization, role] of [
    [producerUser, producer, 'PRODUCER'],
    [transporterUser, transporter, 'TRANSPORTER'],
    [facilityUser, facilityOrganization, 'TREATMENT_OPERATOR'],
    [driverUser, transporter, 'DRIVER'],
  ] as const) {
    await prisma.organizationMember.upsert({
      where: { organizationId_userId: { organizationId: organization.id, userId: user.id } },
      update: {},
      create: { organizationId: organization.id, userId: user.id, roles: [role], status: 'ACTIVE', joinedAt: new Date() },
    });
  }

  const producerSite = await prisma.establishment.upsert({
    where: { organizationId_code: { organizationId: producer.id, code: 'DEMO-PROD-SITE-01' } },
    update: {},
    create: {
      organizationId: producer.id,
      name: 'DEMO — Production Site Sfax',
      code: 'DEMO-PROD-SITE-01',
      type: 'PRODUCTION_SITE',
      addressLine1: 'DEMO — Zone Industrielle Sfax',
      city: 'Sfax',
      governorate: 'Sfax',
      delegation: 'Sfax Ville',
      activities: ['WASTE_GENERATION'],
      isDemo: true,
    },
  });

  await prisma.establishment.upsert({
    where: { organizationId_code: { organizationId: transporter.id, code: 'DEMO-TRANS-DEPOT-01' } },
    update: {},
    create: {
      organizationId: transporter.id,
      name: 'DEMO — Transport Depot',
      code: 'DEMO-TRANS-DEPOT-01',
      type: 'DEPOT',
      addressLine1: 'DEMO — Route de Tunis',
      city: 'Sousse',
      governorate: 'Sousse',
      delegation: 'Sousse Jawhara',
      activities: ['WASTE_TRANSPORT'],
      isDemo: true,
    },
  });

  const facilitySite = await prisma.establishment.upsert({
    where: { organizationId_code: { organizationId: facilityOrganization.id, code: 'DEMO-FAC-SITE-01' } },
    update: {},
    create: {
      organizationId: facilityOrganization.id,
      name: 'DEMO — Treatment Plant',
      code: 'DEMO-FAC-SITE-01',
      type: 'TREATMENT_PLANT',
      addressLine1: 'DEMO — Route de la Récyclerie',
      city: 'Tunis',
      governorate: 'Tunis',
      delegation: 'La Marsa',
      activities: ['WASTE_TREATMENT'],
      isDemo: true,
    },
  });

  await prisma.treatmentFacility.upsert({
    where: { organizationId: facilityOrganization.id },
    update: {},
    create: {
      organizationId: facilityOrganization.id,
      establishmentId: facilitySite.id,
      facilityType: 'MATERIAL_RECOVERY',
      processingCapacity: 120,
      capacityUnitCode: 't',
      operatingStatus: 'ACTIVE',
      isDemo: true,
    },
  });

  const driverProfile = await prisma.driverProfile.upsert({
    where: { userId: driverUser.id },
    update: { status: 'ACTIVE', isDemo: true },
    create: {
      userId: driverUser.id,
      organizationId: transporter.id,
      employeeCode: 'DEMO-DRIVER-01',
      licenseNumber: 'DEMO-LICENSE-01',
      phone: '+21600000000',
      status: 'ACTIVE',
      isDemo: true,
    },
  });

  const vehicle = await prisma.vehicle.upsert({
    where: { registrationNumber: 'DEMO-REG-001' },
    update: { status: 'ACTIVE', isDemo: true },
    create: {
      organizationId: transporter.id,
      registrationNumber: 'DEMO-REG-001',
      type: 'TRUCK',
      capacity: 20,
      capacityUnitCode: 't',
      status: 'ACTIVE',
      isDemo: true,
    },
  });

  const hazard = await prisma.wasteHazardClassification.upsert({
    where: { code: 'DEMO-HAZ-1' },
    update: {},
    create: {
      code: 'DEMO-HAZ-1',
      labelFr: 'DEMO — Dangereux',
      labelEn: 'DEMO — Hazardous',
      labelAr: 'DEMO — خطير',
      isDemo: true,
    },
  });

  await prisma.wasteProperty.upsert({
    where: { code: 'DEMO-PROP-TOXIC' },
    update: {},
    create: {
      code: 'DEMO-PROP-TOXIC',
      labelFr: 'DEMO — Toxique',
      labelEn: 'DEMO — Toxic',
      labelAr: 'DEMO — سام',
    },
  });

  const category = await prisma.wasteCategory.upsert({
    where: { code: 'DEMO-CAT-INDUSTRIAL' },
    update: {},
    create: {
      code: 'DEMO-CAT-INDUSTRIAL',
      nameFr: 'DEMO — Déchets industriels',
      nameEn: 'DEMO — Industrial waste',
      nameAr: 'DEMO — نفايات صناعية',
      isDemo: true,
    },
  });

  const subcategory = await prisma.wasteSubcategory.upsert({
    where: { categoryId_code: { categoryId: category.id, code: 'DEMO-SUB-CHEMICAL' } },
    update: {},
    create: {
      categoryId: category.id,
      code: 'DEMO-SUB-CHEMICAL',
      nameFr: 'DEMO — Déchets chimiques',
      nameEn: 'DEMO — Chemical waste',
      nameAr: 'DEMO — نفايات كيميائية',
      isDemo: true,
    },
  });

  const wasteCode = await prisma.wasteCode.upsert({
    where: { code: 'DEMO-WASTE-001' },
    update: {},
    create: {
      code: 'DEMO-WASTE-001',
      subcategoryId: subcategory.id,
      hazardClassificationId: hazard.id,
      nameFr: 'DEMO — Résidu chimique spécifique',
      nameEn: 'DEMO — Specific chemical residue',
      nameAr: 'DEMO — بقايا كيميائية محددة',
      description: 'DEMO — Code purely illustrative; not an official Tunisian classification.',
      status: 'ACTIVE',
      isDemo: true,
      source: 'DEMO',
    },
  });

  for (const [code, labelFr, labelEn, labelAr, dimension] of [
    ['kg', 'Kilogramme', 'Kilogram', 'كيلوغرام', 'mass'],
    ['t', 'Tonne', 'Tonne', 'طن', 'mass'],
    ['m3', 'Mètre cube', 'Cubic metre', 'متر مكعب', 'volume'],
  ] as const) {
    await prisma.measurementUnit.upsert({
      where: { code },
      update: {},
      create: { code, labelFr, labelEn, labelAr, dimension },
    });
  }

  for (const [code, nameFr, nameEn, nameAr, categoryName] of [
    ['RECYCLING', 'Recyclage', 'Recycling', 'إعادة تدوير', 'MATERIAL_RECOVERY'],
    ['REUSE', 'Réutilisation', 'Reuse', 'إعادة استخدام', 'MATERIAL_RECOVERY'],
    ['RECOVERY', 'Récupération', 'Recovery', 'استرداد', 'MATERIAL_RECOVERY'],
    ['INCINERATION', 'Incinération', 'Incineration', 'حرق', 'THERMAL_TREATMENT'],
    ['LANDFILL', 'Enfouissement', 'Landfill', 'دفن', 'DISPOSAL'],
  ] as const) {
    await prisma.treatmentMethod.upsert({
      where: { code },
      update: {},
      create: { code, nameFr, nameEn, nameAr, category: categoryName, isDemo: true },
    });
  }

  for (const transition of transitions) {
    await prisma.workflowTransition.upsert({
      where: {
        fromStatus_toStatus_action: {
          fromStatus: transition.fromStatus,
          toStatus: transition.toStatus,
          action: transition.action,
        },
      },
      update: {
        toStatus: transition.toStatus,
        requiredPermission: transition.requiredPermission,
        requiredRelationship: transition.requiredRelationship,
        eventType: transition.eventType,
        enabled: true,
      },
      create: transition,
    });
  }

  let manifest = await prisma.manifest.findUnique({ where: { reference: 'DEMO-MANIFEST-0001' } });
  if (!manifest) {
    manifest = await prisma.manifest.create({
      data: {
        reference: 'DEMO-MANIFEST-0001',
        producerOrganizationId: producer.id,
        producerEstablishmentId: producerSite.id,
        wasteCodeId: wasteCode.id,
        description: 'DEMO — Specific chemical residue from a demonstration process',
        quantity: 1.5,
        unitCode: 't',
        packagingInfo: 'DEMO — Sealed drums',
        status: 'DRAFT',
        createdById: producerUser.id,
        transporterOrganizationId: transporter.id,
        transporterEstablishmentId: null,
        vehicleId: vehicle.id,
        destinationFacilityId: (await prisma.treatmentFacility.findUniqueOrThrow({ where: { organizationId: facilityOrganization.id } })).id,
        isDemo: true,
      },
    });
    await prisma.manifestEvent.create({
      data: {
        manifestId: manifest.id,
        eventType: 'ManifestCreated',
        previousStatus: null,
        newStatus: 'DRAFT',
        actorId: producerUser.id,
        organizationId: producer.id,
        metadata: { demo: true },
        idempotencyKey: 'DEMO-MANIFEST-0001-create',
      },
    });
  }

  const facility = await prisma.treatmentFacility.findUniqueOrThrow({ where: { organizationId: facilityOrganization.id } });
  const recyclingMethod = await prisma.treatmentMethod.findUniqueOrThrow({ where: { code: 'RECYCLING' } });
  await prisma.facilityAuthorizedWaste.upsert({
    where: { facilityId_wasteCodeId: { facilityId: facility.id, wasteCodeId: wasteCode.id } },
    update: { status: 'ACTIVE', validFrom: null, validTo: null },
    create: { facilityId: facility.id, wasteCodeId: wasteCode.id, status: 'ACTIVE' },
  });

  const treatmentDemo = await prisma.manifest.findUnique({ where: { reference: 'DEMO-MANIFEST-TREATMENT-0001' } });
  if (!treatmentDemo) {
    const treated = await prisma.manifest.create({
      data: {
        reference: 'DEMO-MANIFEST-TREATMENT-0001',
        producerOrganizationId: producer.id,
        producerEstablishmentId: producerSite.id,
        wasteCodeId: wasteCode.id,
        description: 'DEMO — Treated waste manifest',
        quantity: 2,
        unitCode: 't',
        status: 'CLOSED',
        createdById: producerUser.id,
        destinationFacilityId: facility.id,
        expectedTreatmentMethodId: recyclingMethod.id,
        isDemo: true,
        version: 1,
      },
    });
    const reception = await prisma.receptionRecord.create({
      data: {
        manifestId: treated.id,
        facilityId: facility.id,
        receivedAt: new Date('2026-02-02T08:00:00.000Z'),
        receivedQuantity: 2,
        acceptedQuantity: 1.8,
        rejectedQuantity: 0.2,
        unitCode: 't',
        acceptedById: facilityUser.id,
        notes: 'DEMO reception record',
      },
    });
    const operation = await prisma.treatmentOperation.create({
      data: {
        manifestId: treated.id,
        facilityId: facility.id,
        receptionId: reception.id,
        methodId: recyclingMethod.id,
        treatmentDate: new Date('2026-02-03T08:00:00.000Z'),
        processedQuantity: 1.8,
        unitCode: 't',
        residualQuantity: 0.2,
        residualUnitCode: 't',
        status: 'COMPLETED',
        createdById: facilityUser.id,
      },
    });
    await prisma.finalDestinationRecord.create({
      data: {
        operationId: operation.id,
        destinationName: 'DEMO — Aggregates facility',
        destinationType: 'MATERIAL_RECOVERY',
        address: 'DEMO address, Sfax',
        quantity: 1.6,
        unitCode: 't',
      },
    });
    await prisma.treatmentCertificate.create({
      data: {
        operationId: operation.id,
        certificateNumber: 'DEMO-TC-0001',
        issuedAt: new Date('2026-02-04T08:00:00.000Z'),
        issuedById: facilityUser.id,
        metadata: { demo: true },
      },
    });
  }

  const collectionPlan = await prisma.collectionPlan.upsert({
    where: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' },
    update: {
      manifestId: manifest.id,
      status: 'ASSIGNED',
      scheduledAt: new Date('2026-02-01T08:00:00.000Z'),
      location: 'DEMO — Tunis collection point',
      version: 1,
      isDemo: true,
    },
    create: {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      manifestId: manifest.id,
      organizationId: producer.id,
      establishmentId: producerSite.id,
      status: 'ASSIGNED',
      scheduledAt: new Date('2026-02-01T08:00:00.000Z'),
      confirmedAt: null,
      location: 'DEMO — Tunis collection point',
      notes: 'DEMO collection plan; not operational data.',
      version: 1,
      createdById: producerUser.id,
      isDemo: true,
    },
  });

  await prisma.collectionAssignment.upsert({
    where: { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' },
    update: {
      manifestId: manifest.id,
      status: 'ASSIGNED',
      driverId: driverProfile.id,
      vehicleId: vehicle.id,
      isDemo: true,
    },
    create: {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      collectionPlanId: collectionPlan.id,
      manifestId: manifest.id,
      transporterOrganizationId: transporter.id,
      driverId: driverProfile.id,
      vehicleId: vehicle.id,
      status: 'ASSIGNED',
      scheduledAt: new Date('2026-02-01T08:00:00.000Z'),
      version: 0,
      isDemo: true,
      idempotencyKey: 'DEMO-COLLECTION-ASSIGNMENT-0001',
    },
  });

  await prisma.collectionEvent.upsert({
    where: {
      collectionPlanId_idempotencyKey: {
        collectionPlanId: collectionPlan.id,
        idempotencyKey: 'DEMO-COLLECTION-PLANNED-0001',
      },
    },
    update: {},
    create: {
      collectionPlanId: collectionPlan.id,
      eventType: 'CollectionPlanned',
      actorId: producerUser.id,
      metadata: { demo: true },
      idempotencyKey: 'DEMO-COLLECTION-PLANNED-0001',
    },
  });

  const transportAssignment = await prisma.transportAssignment.upsert({
    where: { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' },
    update: {
      manifestId: manifest.id,
      status: 'ASSIGNED',
      driverId: driverProfile.id,
      vehicleId: vehicle.id,
      isDemo: true,
    },
    create: {
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      manifestId: manifest.id,
      transporterOrganizationId: transporter.id,
      driverId: driverProfile.id,
      vehicleId: vehicle.id,
      status: 'ASSIGNED',
      version: 0,
      isDemo: true,
      idempotencyKey: 'DEMO-TRANSPORT-ASSIGNMENT-0001',
    },
  });

  await prisma.transportEvent.upsert({
    where: {
      transportAssignmentId_idempotencyKey: {
        transportAssignmentId: transportAssignment.id,
        idempotencyKey: 'DEMO-TRANSPORT-ASSIGNED-0001',
      },
    },
    update: {},
    create: {
      transportAssignmentId: transportAssignment.id,
      eventType: 'TransportAssigned',
      actorId: transporterUser.id,
      metadata: { demo: true },
      idempotencyKey: 'DEMO-TRANSPORT-ASSIGNED-0001',
    },
  });

  await prisma.gpsLocation.upsert({
    where: {
      transportAssignmentId_idempotencyKey: {
        transportAssignmentId: transportAssignment.id,
        idempotencyKey: 'DEMO-GPS-0001',
      },
    },
    update: {},
    create: {
      transportAssignmentId: transportAssignment.id,
      driverId: driverProfile.id,
      latitude: 36.8065,
      longitude: 10.1815,
      accuracyMeters: 10,
      recordedAt: new Date('2026-02-01T09:00:00.000Z'),
      isDemo: true,
      idempotencyKey: 'DEMO-GPS-0001',
    },
  });

  await prisma.incident.upsert({
    where: {
      organizationId_idempotencyKey: {
        organizationId: transporter.id,
        idempotencyKey: 'DEMO-INCIDENT-0001',
      },
    },
    update: {},
    create: {
      manifestId: manifest.id,
      transportAssignmentId: transportAssignment.id,
      organizationId: transporter.id,
      reportedById: driverUser.id,
      type: 'DELAY',
      description: 'DEMO — Retard de collecte illustratif.',
      severity: 'LOW',
      status: 'OPEN',
      occurredAt: new Date('2026-02-01T10:00:00.000Z'),
      metadata: { demo: true },
      version: 0,
      isDemo: true,
      idempotencyKey: 'DEMO-INCIDENT-0001',
    },
  });

  const findingCategories = [
    { code: 'DOCUMENTATION', nameFr: 'Documentation', nameEn: 'Documentation', nameAr: 'التوثيق' },
    { code: 'TRACKING', nameFr: 'Traçabilité', nameEn: 'Traceability', nameAr: 'التتبع' },
    { code: 'WASTE_CLASSIFICATION', nameFr: 'Classification des déchets', nameEn: 'Waste classification', nameAr: 'تصنيف النفايات' },
    { code: 'TREATMENT', nameFr: 'Traitement', nameEn: 'Treatment', nameAr: 'المعالجة' },
    { code: 'TRANSPORT', nameFr: 'Transport', nameEn: 'Transport', nameAr: 'النقل' },
  ];
  for (const category of findingCategories) {
    await prisma.inspectionFindingCategory.upsert({
      where: { code: category.code },
      update: { ...category, isActive: true, isDemo: false },
      create: { ...category, isActive: true, isDemo: false },
    });
  }
  await prisma.inspectionFindingCategory.upsert({
    where: { code: 'DEMO_DOCUMENTATION' },
    update: { nameFr: 'DEMO — Documentation', nameEn: 'DEMO — Documentation', nameAr: 'DEMO — التوثيق', isActive: true, isDemo: true },
    create: { code: 'DEMO_DOCUMENTATION', nameFr: 'DEMO — Documentation', nameEn: 'DEMO — Documentation', nameAr: 'DEMO — التوثيق', isActive: true, isDemo: true },
  });

  const inspectionDemo = await prisma.inspectionReport.findUnique({
    where: { reference: 'DEMO-INSPECTION-0001' },
  });
  if (!inspectionDemo) {
    const report = await prisma.inspectionReport.create({
      data: {
        reference: 'DEMO-INSPECTION-0001',
        inspectorId: inspector.id,
        organizationId: producer.id,
        status: 'COMPLETED',
        scheduledAt: new Date('2026-02-05T08:00:00.000Z'),
        completedAt: new Date('2026-02-05T12:00:00.000Z'),
        summary: 'DEMO — inspection findings and corrective actions',
        isDemo: true,
        version: 2,
      },
    });
    const finding = await prisma.inspectionFinding.create({
      data: {
        reportId: report.id,
        category: 'DEMO_DOCUMENTATION',
        severity: 'MINOR',
        description: 'DEMO — missing supporting attachment',
        ruleReference: 'DEMO-RULE-01',
        status: 'CLOSED',
        isDemo: true,
        version: 2,
      },
    });
    await prisma.correctiveAction.create({
      data: {
        findingId: finding.id,
        description: 'DEMO — upload supporting attachment',
        assignedToId: producerUser.id,
        dueAt: new Date('2026-02-10T08:00:00.000Z'),
        status: 'VERIFIED',
        completedAt: new Date('2026-02-08T08:00:00.000Z'),
        isDemo: true,
        version: 2,
      },
    });
    await prisma.inspectionEvent.create({
      data: {
        entityType: 'inspection-create',
        entityId: report.id,
        reportId: report.id,
        eventType: 'InspectionCreated',
        newStatus: 'DRAFT',
        actorId: inspector.id,
        organizationId: producer.id,
        idempotencyKey: 'DEMO-INSPECTION-0001',
        metadata: { demo: true },
      },
    });
  }

  console.log(`DEMO seed complete. Government organization: ${government.id}. Demo manifest: ${manifest.id}.`);
  console.log(`DEMO credentials: admin@demo.waste.tn / producer@demo.waste.tn / transporter@demo.waste.tn / facility@demo.waste.tn / driver@demo.waste.tn / inspector@demo.waste.tn — password: ${demoPassword}`);
  }, { maxWait: 30000, timeout: 180000 });
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
