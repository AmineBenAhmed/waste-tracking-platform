import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditAction, Prisma } from '../../generated/prisma/client';
import argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import type {
  LoginInput,
  PasswordResetConfirmInput,
  RegisterInput,
  UpdateProfileInput,
} from '@wtp/shared-validation';
import { readEnv } from '../../config/app-config';
import { DatabaseContextService } from '../../common/prisma/database-context.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { OutboxService } from '../../common/outbox/outbox.service';
import { TokenService } from '../tokens/token.service';
import type { AuthUser } from '../access/access.types';
import { ttlToMs } from './ttl';

type DbClient = PrismaService | Prisma.TransactionClient;

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  refreshExpiresAt: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly config: ConfigService,
    private readonly context: DatabaseContextService,
  ) {}

  async register(input: RegisterInput, meta: RequestMeta): Promise<AuthTokens> {
    return this.context.runAsSystem(() => this.registerInternal(input, meta));
  }

  private async registerInternal(input: RegisterInput, meta: RequestMeta): Promise<AuthTokens> {
    const email = this.normalizeEmail(input.email);
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('Email is already registered');

    const passwordHash = await argon2.hash(input.password);
    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone,
        locale: input.locale,
      },
    });

    await this.audit.log(this.prisma, {
      action: AuditAction.USER_CREATED,
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
      ...meta,
    });
    await this.outbox.write(this.prisma, {
      aggregateType: 'user',
      aggregateId: user.id,
      eventType: 'user.registered',
      payload: { email, locale: user.locale },
    });

    return this.createSession(this.prisma, this.toAuthUser(user), meta);
  }

  async login(input: LoginInput, meta: RequestMeta): Promise<AuthTokens> {
    return this.context.runAsSystem(() => this.loginInternal(input, meta));
  }

  private async loginInternal(input: LoginInput, meta: RequestMeta): Promise<AuthTokens> {
    const email = this.normalizeEmail(input.email);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.deletedAt || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordMatches = await argon2.verify(user.passwordHash, input.password);
    if (!passwordMatches) {
      await this.audit.log(this.prisma, {
        action: AuditAction.LOGIN_FAILED,
        entityType: 'user',
        entityId: user.id,
        actorId: user.id,
        ...meta,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.audit.log(this.prisma, {
      action: AuditAction.LOGIN,
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
      ...meta,
    });
    return this.createSession(this.prisma, this.toAuthUser(user), meta);
  }

  async refresh(refreshToken: string, meta: RequestMeta): Promise<AuthTokens> {
    return this.context.runAsSystem(() => this.refreshInternal(refreshToken, meta));
  }

  private async refreshInternal(refreshToken: string, meta: RequestMeta): Promise<AuthTokens> {
    const session = await this.prisma.session.findUnique({
      where: { refreshTokenHash: this.tokens.hashToken(refreshToken) },
    });
    if (!session) throw new UnauthorizedException('Invalid refresh token');

    if (session.revokedAt) {
      await this.prisma.session.updateMany({
        where: { familyId: session.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.log(this.prisma, {
        action: AuditAction.LOGIN_FAILED,
        entityType: 'session',
        entityId: session.id,
        actorId: session.userId,
        metadata: { reason: 'REFRESH_TOKEN_REUSE' },
        ...meta,
      });
      throw new UnauthorizedException('Refresh token reuse detected');
    }
    if (session.expiresAt.getTime() < Date.now()) throw new UnauthorizedException('Refresh token expired');

    const user = await this.prisma.user.findUnique({ where: { id: session.userId } });
    if (!user || user.deletedAt || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
      const tokens = await this.createSession(tx, this.toAuthUser(user), meta, session.familyId);
      await this.audit.log(tx, {
        action: AuditAction.LOGIN,
        entityType: 'session',
        entityId: session.id,
        actorId: user.id,
        metadata: { reason: 'REFRESH' },
        ...meta,
      });
      return tokens;
    });
  }

  async logout(sessionId: string, meta: RequestMeta): Promise<void> {
    return this.context.runAsSystem(() => this.logoutInternal(sessionId, meta));
  }

  private async logoutInternal(sessionId: string, meta: RequestMeta): Promise<void> {
    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session) return;
    await this.prisma.session.update({ where: { id: sessionId }, data: { revokedAt: new Date() } });
    await this.audit.log(this.prisma, {
      action: AuditAction.LOGOUT,
      entityType: 'session',
      entityId: sessionId,
      actorId: session.userId,
      ...meta,
    });
  }

  async listSessions(userId: string) {
    return this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, ipAddress: true, userAgent: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeSession(userId: string, sessionId: string, meta: RequestMeta): Promise<void> {
    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session || session.userId !== userId) throw new UnauthorizedException('Session not found');
    await this.logout(sessionId, meta);
  }

  async requestPasswordReset(email: string, meta: RequestMeta): Promise<void> {
    return this.context.runAsSystem(() => this.requestPasswordResetInternal(email, meta));
  }

  private async requestPasswordResetInternal(email: string, meta: RequestMeta): Promise<void> {
    const normalized = this.normalizeEmail(email);
    const user = await this.prisma.user.findUnique({ where: { email: normalized } });
    if (!user || user.status !== 'ACTIVE') return;

    const token = this.tokens.randomToken();
    const ttl = readEnv(this.config).PASSWORD_RESET_TTL;
    const expiresAt = new Date(Date.now() + ttlToMs(ttl));
    await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.create({
        data: { userId: user.id, tokenHash: this.tokens.hashToken(token), expiresAt },
      });
      await this.outbox.write(tx, {
        aggregateType: 'user',
        aggregateId: user.id,
        eventType: 'user.password_reset_requested',
        payload: { email: user.email, token, expiresAt: expiresAt.toISOString() },
      });
      await this.audit.log(tx, {
        action: AuditAction.PASSWORD_RESET,
        entityType: 'user',
        entityId: user.id,
        actorId: user.id,
        metadata: { reason: 'REQUESTED' },
        ...meta,
      });
    });
  }

  async confirmPasswordReset(input: PasswordResetConfirmInput, meta: RequestMeta): Promise<void> {
    return this.context.runAsSystem(() => this.confirmPasswordResetInternal(input, meta));
  }

  private async confirmPasswordResetInternal(input: PasswordResetConfirmInput, meta: RequestMeta): Promise<void> {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: this.tokens.hashToken(input.token) },
    });
    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('Invalid or expired password reset token');
    }

    const passwordHash = await argon2.hash(input.password);
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) throw new UnauthorizedException('Invalid or expired password reset token');
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      });
      await tx.session.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.log(tx, {
        action: AuditAction.PASSWORD_RESET,
        entityType: 'user',
        entityId: record.userId,
        actorId: record.userId,
        metadata: { reason: 'COMPLETED' },
        ...meta,
      });
    });
  }

  async updateProfile(userId: string, input: UpdateProfileInput, meta: RequestMeta) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone,
        locale: input.locale,
      },
    });
    await this.audit.log(this.prisma, {
      action: AuditAction.USER_UPDATED,
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
      ...meta,
    });
    return this.toAuthUser(user);
  }

  private async createSession(
    client: DbClient,
    user: AuthUser,
    meta: RequestMeta,
    familyId: string = randomUUID(),
  ): Promise<AuthTokens> {
    const refreshToken = this.tokens.randomToken();
    const refreshExpiresAt = new Date(Date.now() + ttlToMs(readEnv(this.config).JWT_REFRESH_TTL));
    const session = await client.session.create({
      data: {
        userId: user.id,
        refreshTokenHash: this.tokens.hashToken(refreshToken),
        familyId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        expiresAt: refreshExpiresAt,
      },
    });
    return {
      accessToken: this.tokens.signAccess(user, session.id),
      refreshToken,
      tokenType: 'Bearer',
      refreshExpiresAt: refreshExpiresAt.toISOString(),
    };
  }

  private toAuthUser(user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    locale: string;
    tokenVersion: number;
  }): AuthUser {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      locale: user.locale,
      tokenVersion: user.tokenVersion,
    };
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }
}
