import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { Prisma } from '../../generated/prisma/client';
import { ZodError } from 'zod';
import type { CorrelationRequest } from '../interceptors/correlation.interceptor';

interface ErrorBody {
  statusCode: number;
  code: string;
  message: string;
  details?: Record<string, unknown>;
  correlationId: string;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse();
    const request = context.getRequest<CorrelationRequest>();
    const correlationId = request.correlationId ?? 'unknown';
    const body = this.toBody(exception, correlationId);

    if (body.statusCode >= 500) {
      this.logger.error({ correlationId, message: body.message, stack: exception instanceof Error ? exception.stack : undefined });
    }

    this.httpAdapterHost.httpAdapter.reply(response, body, body.statusCode);
  }

  private toBody(exception: unknown, correlationId: string): ErrorBody {
    if (exception instanceof ZodError) {
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload',
        details: { issues: exception.flatten() },
        correlationId,
      };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        return {
          statusCode: HttpStatus.CONFLICT,
          code: 'UNIQUE_CONSTRAINT',
          message: 'A record with these values already exists',
          correlationId,
        };
      }
      if (exception.code === 'P2025') {
        return {
          statusCode: HttpStatus.NOT_FOUND,
          code: 'NOT_FOUND',
          message: 'Resource not found',
          correlationId,
        };
      }
      if (exception.code === 'P2034') {
        return {
          statusCode: HttpStatus.CONFLICT,
          code: 'CONCURRENT_UPDATE',
          message: 'The resource was modified by another request',
          correlationId,
        };
      }
    }

    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      const details =
        typeof response === 'object' && response !== null && 'message' in response
          ? { message: (response as { message: unknown }).message }
          : undefined;
      return {
        statusCode: exception.getStatus(),
        code: exception.name,
        message: exception.message,
        details,
        correlationId,
      };
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
      correlationId,
    };
  }
}
