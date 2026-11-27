import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { join } from 'node:path';
import { parseAppEnv } from '@wtp/config';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { CatalogModule } from './catalog/catalog.module';
import { HealthModule } from './common/health/health.module';
import { CorrelationInterceptor } from './common/interceptors/correlation.interceptor';
import { DatabaseContextInterceptor } from './common/interceptors/database-context.interceptor';
import { OutboxRelayModule } from './common/outbox-relay/outbox-relay.module';
import { QueueModule } from './common/queues/queue.module';
import { PrismaModule } from './common/prisma/prisma.module';
import { AccessContextGuard } from './identity/access/access-context.guard';
import { AccessModule } from './identity/access/access.module';
import { JwtAuthGuard } from './identity/access/jwt-auth.guard';
import { PermissionsGuard } from './identity/access/permissions.guard';
import { IdentityModule } from './identity/identity.module';
import { InspectionsModule } from './inspections/inspections.module';
import { ManifestsModule } from './manifests/manifests.module';
import { OperationsModule } from './operations/operations.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { ReportsModule } from './reports/reports.module';
import { TreatmentModule } from './treatment/treatment.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['.env', join(__dirname, '../../../.env')],
      load: [() => parseAppEnv()],
    }),
    ThrottlerModule.forRootAsync({
      useFactory: () => {
        const env = parseAppEnv();
        return [{ ttl: env.RATE_LIMIT_TTL * 1000, limit: env.RATE_LIMIT_MAX }];
      },
    }),
    HealthModule,
    QueueModule,
    OutboxRelayModule,
    PrismaModule,
    AccessModule,
    IdentityModule,
    OrganizationsModule,
    CatalogModule,
    ManifestsModule,
    OperationsModule,
    TreatmentModule,
    InspectionsModule,
    ReportsModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: CorrelationInterceptor },
    { provide: APP_INTERCEPTOR, useClass: DatabaseContextInterceptor },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: AccessContextGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
