import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  loginSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  registerSchema,
  updateProfileSchema,
} from '@wtp/shared-validation';
import { readEnv } from '../../config/app-config';
import { zodPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthService, type AuthTokens } from './auth.service';
import { requestMeta } from './request-meta';
import { Access, CurrentUser } from '../access/request.decorators';
import { Public } from '../access/decorators';
import type { AccessContext, AuthUser, AuthenticatedRequest } from '../access/access.types';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  async register(
    @Body(zodPipe(registerSchema)) body: unknown,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.register(registerSchema.parse(body), requestMeta(request));
    return this.presentTokens(result, response);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  async login(
    @Body(zodPipe(loginSchema)) body: unknown,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(loginSchema.parse(body), requestMeta(request));
    return this.presentTokens(result, response);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('refresh')
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const token = request.cookies?.[readEnv(this.config).REFRESH_COOKIE_NAME];
    if (!token) throw new ForbiddenException('Missing refresh cookie');
    const result = await this.auth.refresh(token, requestMeta(request));
    return this.presentTokens(result, response);
  }

  @HttpCode(204)
  @Post('logout')
  async logout(@CurrentUser() user: AuthUser, @Req() request: AuthenticatedRequest, @Res({ passthrough: true }) response: Response) {
    if (!user) throw new ForbiddenException('Unauthenticated');
    const sessionId = request.sessionId;
    if (sessionId) await this.auth.logout(sessionId, requestMeta(request));
    response.clearCookie(readEnv(this.config).REFRESH_COOKIE_NAME, this.cookieOptions());
  }

  @Get('me')
  me(@Access() access?: AccessContext) {
    if (!access) throw new ForbiddenException('Access context unavailable');
    return access;
  }

  @Patch('profile')
  updateProfile(
    @CurrentUser() user: AuthUser,
    @Body(zodPipe(updateProfileSchema)) body: unknown,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!user) throw new ForbiddenException('Unauthenticated');
    return this.auth.updateProfile(user.id, updateProfileSchema.parse(body), requestMeta(request));
  }

  @Get('sessions')
  sessions(@CurrentUser() user: AuthUser) {
    if (!user) throw new ForbiddenException('Unauthenticated');
    return this.auth.listSessions(user.id);
  }

  @Delete('sessions/:id')
  async revokeSession(
    @CurrentUser() user: AuthUser,
    @Param('id') sessionId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!user) throw new ForbiddenException('Unauthenticated');
    await this.auth.revokeSession(user.id, sessionId, requestMeta(request));
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post('password-reset/request')
  @HttpCode(202)
  async requestPasswordReset(
    @Body(zodPipe(passwordResetRequestSchema)) body: unknown,
    @Req() request: AuthenticatedRequest,
  ) {
    await this.auth.requestPasswordReset(passwordResetRequestSchema.parse(body).email, requestMeta(request));
    return { accepted: true };
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('password-reset/confirm')
  async confirmPasswordReset(
    @Body(zodPipe(passwordResetConfirmSchema)) body: unknown,
    @Req() request: AuthenticatedRequest,
  ) {
    await this.auth.confirmPasswordReset(passwordResetConfirmSchema.parse(body), requestMeta(request));
    return { updated: true };
  }

  private presentTokens(tokens: AuthTokens, response: Response) {
    response.cookie(readEnv(this.config).REFRESH_COOKIE_NAME, tokens.refreshToken, this.cookieOptions());
    return {
      accessToken: tokens.accessToken,
      tokenType: tokens.tokenType,
      refreshExpiresAt: tokens.refreshExpiresAt,
    };
  }

  private cookieOptions() {
    const env = readEnv(this.config);
    return {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'lax' as const,
      path: `/${env.API_PREFIX.replace(/^\/+|\/+$/g, '')}/auth`,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    };
  }
}
