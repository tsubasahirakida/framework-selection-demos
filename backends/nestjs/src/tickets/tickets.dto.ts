import {
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { priorities, statuses } from '../db/schema.js';

export class CreateTicketDto {
  // 空白だけも不正にする
  @Matches(/\S/)
  @MaxLength(200)
  @IsString()
  subject: string;

  @IsEmail()
  @MaxLength(254)
  customerEmail: string;

  @Matches(/\S/)
  @MaxLength(10_000)
  @IsString()
  body: string;
}

export class CreateReplyDto {
  @Matches(/\S/)
  @MaxLength(10_000)
  @IsString()
  body: string;
}

export class ListTicketsQuery {
  @IsOptional()
  @IsIn(statuses)
  status?: (typeof statuses)[number];

  @IsOptional()
  @IsIn(priorities)
  priority?: (typeof priorities)[number];
}

export class UpdateTicketDto {
  // @IsOptional() は null も通すので、送られたときは必ず調べる形にする
  @ValidateIf((dto: UpdateTicketDto) => dto.status !== undefined)
  @IsIn(statuses)
  status?: (typeof statuses)[number];

  @ValidateIf((dto: UpdateTicketDto) => dto.priority !== undefined)
  @IsIn(priorities)
  priority?: (typeof priorities)[number];

  // null は「担当を外す」
  @ValidateIf(
    (dto: UpdateTicketDto) =>
      dto.assigneeId !== undefined && dto.assigneeId !== null,
  )
  @IsInt()
  assigneeId?: number | null;
}
