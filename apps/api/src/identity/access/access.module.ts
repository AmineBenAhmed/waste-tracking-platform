import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { AccessContextGuard } from './access-context.guard';
import { JwtAuthGuard } from './jwt-auth.guard';
import { PermissionsGuard } from './permissions.guard';
import { ScopeService } from './scope.service';
import { TokenService } from '../tokens/token.service';

@Module({
  imports: [PrismaModule, ConfigModule],
  providers: [TokenService, JwtAuthGuard, AccessContextGuard, PermissionsGuard, ScopeService],
  exports: [TokenService, JwtAuthGuard, AccessContextGuard, PermissionsGuard, ScopeService],
})
export class AccessModule {}
