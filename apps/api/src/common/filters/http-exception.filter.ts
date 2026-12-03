import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    if (response.headersSent) {
      return;
    }

    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse = isHttpException ? exception.getResponse() : null;

    let publicMessage = 'Internal server error';
    let errors: unknown = undefined;

    if (isHttpException) {
      if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const resObj = exceptionResponse as Record<string, any>;
        publicMessage = resObj.message || publicMessage;
        if (Array.isArray(resObj.message)) {
          errors = resObj.message.map((msg: string) => ({ message: msg }));
          publicMessage = resObj.message.join(', ');
        } else if (resObj.errors) {
          errors = resObj.errors;
        }
      } else if (typeof exceptionResponse === 'string') {
        publicMessage = exceptionResponse;
      }
    } else if (process.env.NODE_ENV !== 'production' && exception instanceof Error) {
      // Keep public HTTP response redacted on 500 internal errors per security standard,
      // while logging internal detail server-side.
      publicMessage = 'Internal server error';
    }

    const internalMessage =
      exception instanceof Error ? exception.message : String(exception);

    const requestId =
      (request.headers['x-request-id'] as string) ||
      `req_${Math.random().toString(36).substring(2, 10)}`;

    const sanitizedUrl = (request.originalUrl || request.url || '').replace(
      /(token|secret|password|key)=([^&]+)/gi,
      '$1=[REDACTED]'
    );

    this.logger.error(
      `[${requestId}] ${request.method} ${sanitizedUrl} - Status ${status} - Error: ${internalMessage}`,
      exception instanceof Error ? exception.stack : undefined
    );

    response.status(status).json({
      success: false,
      statusCode: status,
      error: isHttpException ? exception.name : 'InternalServerError',
      message: publicMessage,
      ...(errors ? { errors } : {}),
      meta: {
        requestId,
        timestamp: new Date().toISOString()
      }
    });
  }
}
