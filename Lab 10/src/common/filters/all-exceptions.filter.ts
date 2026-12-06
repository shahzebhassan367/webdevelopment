import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { flowHeader, requestContext, STAGES, trace } from '../request-context';

/** PostgreSQL error codes -> HTTP answers */
const PG_ERRORS: Record<string, { status: number; message: string }> = {
  '23505': { status: HttpStatus.CONFLICT, message: 'This record already exists (unique rule in the database)' },
  '23503': { status: HttpStatus.CONFLICT, message: 'This record is linked to other data (foreign key rule in the database)' },
  '23514': { status: HttpStatus.BAD_REQUEST, message: 'A value breaks a rule of the database (check constraint)' },
  '22P02': { status: HttpStatus.BAD_REQUEST, message: 'A value has the wrong type for the database' }
};

/**
 * STAGE 7 - Exception filter (only runs when something threw).
 * Every error - from a guard, pipe, controller or a real bug - leaves the API as:
 *   { success: false, statusCode, error, messages: [...], path, method, requestId, timestamp }
 * PostgreSQL rule violations become 400/409; unknown errors become a 500 without leaking details.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let messages: string[] = ['Something went wrong on the server'];

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      const raw = typeof body === 'string' ? body : (body as { message?: string | string[] }).message ?? exception.message;
      messages = Array.isArray(raw) ? raw : [raw];
    } else if (exception instanceof QueryFailedError) {
      // PostgreSQL rule broken (UNIQUE / CHECK / FOREIGN KEY): a client problem, not a crash
      const code = (exception as QueryFailedError & { code?: string }).code ?? '';
      const known = PG_ERRORS[code];
      if (known) {
        [status, messages] = [known.status, [known.message]];
      } else {
        this.logger.error(exception.message);
      }
    } else {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    trace(STAGES.filter, `${status} ${messages.join(' | ')}`);
    res.setHeader('X-Request-Flow', flowHeader());

    res.status(status).json({
      success: false,
      statusCode: status,
      error: HttpStatus[status] ?? 'ERROR',
      messages,
      path: req.originalUrl,
      method: req.method,
      requestId: requestContext.getStore()?.requestId,
      timestamp: new Date().toISOString()
    });
  }
}
