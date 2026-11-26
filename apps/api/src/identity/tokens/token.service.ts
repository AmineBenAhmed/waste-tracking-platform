import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtPayload, sign, verify, type SignOptions } from 'jsonwebtoken';
import { createHash, randomBytes } from 'node:crypto';
import { readEnv } from '../../config/app-config';
import type { AuthUser } from '../access/access.types';

export interface AccessTokenPayload extends JwtPayload {
  sub: string;
  sessionId: string;
  tokenVersion: number;
}

@Injectable()
export class TokenService {
  constructor(private readonly config: ConfigService) {}

  signAccess(user: AuthUser, sessionId: string): string {
    const env = readEnv(this.config);
    return sign(
      { sessionId, tokenVersion: user.tokenVersion },
      env.JWT_ACCESS_SECRET,
      { subject: user.id, expiresIn: env.JWT_ACCESS_TTL as SignOptions['expiresIn'] },
    );
  }

  verifyAccess(token: string): AccessTokenPayload {
    const env = readEnv(this.config);
    const decoded = verify(token, env.JWT_ACCESS_SECRET);
    if (typeof decoded === 'string' || !decoded.sub || typeof decoded.sessionId !== 'string' || typeof decoded.tokenVersion !== 'number') {
      throw new Error('Invalid access token payload');
    }
    return decoded as AccessTokenPayload;
  }

  randomToken(): string {
    return randomBytes(32).toString('base64url');
  }

  hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
