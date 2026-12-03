import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Optional
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Request } from 'express';
import { RAW_RESPONSE_KEY } from '../decorators/auth.decorators';

export interface StandardResponse<T> {
  success: boolean;
  statusCode: number;
  data: T;
  meta: {
    requestId: string;
    timestamp: string;
  };
}

export function serializeBigInts(value: unknown): unknown {
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => serializeBigInts(item));
  }
  const output: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    output[k] = serializeBigInts(v);
  }
  return output;
}

@Injectable()
export class TransformInterceptor<T>
  implements NestInterceptor<T, StandardResponse<T> | T>
{
  constructor(@Optional() private readonly reflector?: Reflector) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler
  ): Observable<StandardResponse<T> | T> {
    const isRaw =
      this.reflector?.getAllAndOverride<boolean>(RAW_RESPONSE_KEY, [
        context.getHandler(),
        context.getClass()
      ]) ??
      Boolean(
        Reflect.getMetadata(RAW_RESPONSE_KEY, context.getHandler()) ||
          Reflect.getMetadata(RAW_RESPONSE_KEY, context.getClass())
      );

    if (isRaw) {
      return next.handle().pipe(map((resData) => serializeBigInts(resData) as T));
    }

    const ctx = context.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest<Request>();
    const statusCode = response.statusCode;

    const requestId =
      (request.headers['x-request-id'] as string) ||
      `req_${Math.random().toString(36).substring(2, 10)}`;

    return next.handle().pipe(
      map((resData) => {
        const sanitized = serializeBigInts(resData) as any;

        if (sanitized && typeof sanitized === 'object' && sanitized.__isEnvelope) {
          delete sanitized.__isEnvelope;
          return {
            ...sanitized,
            meta: {
              requestId,
              timestamp: new Date().toISOString(),
              ...(sanitized.meta || {})
            }
          };
        }

        return {
          success: true,
          statusCode,
          data: sanitized,
          meta: {
            requestId,
            timestamp: new Date().toISOString()
          }
        };
      })
    );
  }
}
