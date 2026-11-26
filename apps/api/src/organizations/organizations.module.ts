import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { PrismaModule } from '../common/prisma/prisma.module';
import { AccessModule } from '../identity/access/access.module';
import { AuditController } from '../audit/audit.controller';
import { OrganizationsService } from './organizations.service';
import { OrganizationsController } from './organizations.controller';
import { UsersController } from './users.controller';
import { InvitationsController } from './invitations.controller';

@Module({
  imports: [PrismaModule, AccessModule, AuditModule],
  controllers: [OrganizationsController, UsersController, InvitationsController, AuditController],
  providers: [OrganizationsService],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
