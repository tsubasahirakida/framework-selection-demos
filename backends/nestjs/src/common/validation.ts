import {
  BadRequestException,
  type ValidationPipeOptions,
} from '@nestjs/common';

export const validationOptions: ValidationPipeOptions = {
  // DTO にない項目は捨てる
  whitelist: true,
  exceptionFactory: (errors) =>
    new BadRequestException({ fields: errors.map((error) => error.property) }),
};
