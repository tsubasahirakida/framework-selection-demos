import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from '@nestjs/common';
import type { Response } from 'express';

const codes: Record<number, string> = {
  400: 'invalid',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
};

// Nest の既定のエラーの形を、この本の約束の形にする
@Catch(HttpException)
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const status = exception.getStatus();
    const detail = exception.getResponse();
    const error = codes[status];
    if (!error) return response.status(status).json(detail);
    const fields =
      typeof detail === 'object' && 'fields' in detail ? detail.fields : [];
    response
      .status(status)
      .json(status === 400 ? { error, fields } : { error });
  }
}
