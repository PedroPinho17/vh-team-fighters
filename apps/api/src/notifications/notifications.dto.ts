import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from "class-validator";
import { NotificationAudience, NotificationChannel, NotificationRecipientStatus } from "@vh/database";

export const NOTIFICATION_LIMITS = {
  subject: 200,
  body: 4000,
  memberIds: 200,
  modalityIds: 50,
} as const;

export const TEMPLATE_KEYS = ["payment_reminder", "payment_overdue", "general"] as const;

export class NotificationAudienceDto {
  @IsEnum(NotificationAudience, { message: "Público inválido." })
  type!: NotificationAudience;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(NOTIFICATION_LIMITS.memberIds, {
    message: `Escolhe no máximo ${NOTIFICATION_LIMITS.memberIds} atletas.`,
  })
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  memberIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(NOTIFICATION_LIMITS.modalityIds)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  modalityIds?: string[];

  /** YYYY-MM or YYYY; empty = every period (payment audiences only). */
  @IsOptional()
  @IsString()
  @Matches(/^(\d{4}(-\d{2})?)?$/, { message: "Período inválido (AAAA-MM ou AAAA)." })
  period?: string;
}

/** Audience counts and a sample message, without sending anything. */
export class NotificationPreviewDto {
  @IsEnum(NotificationChannel, { message: "Canal inválido." })
  channel!: NotificationChannel;

  @ValidateNested()
  @Type(() => NotificationAudienceDto)
  audience!: NotificationAudienceDto;

  @IsOptional()
  @IsIn(TEMPLATE_KEYS as unknown as string[], { message: "Modelo de mensagem inválido." })
  templateKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(NOTIFICATION_LIMITS.subject, { message: "O assunto tem no máximo 200 caracteres." })
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(NOTIFICATION_LIMITS.body, { message: "A mensagem tem no máximo 4000 caracteres." })
  body?: string;

  /** Also «Notificação na app» for members whose contact email has a device. */
  @IsOptional()
  @IsBoolean({ message: "Opção de notificação na app inválida." })
  push?: boolean;
}

export class CreateNotificationDto {
  @IsEnum(NotificationChannel, { message: "Canal inválido." })
  channel!: NotificationChannel;

  @ValidateNested()
  @Type(() => NotificationAudienceDto)
  audience!: NotificationAudienceDto;

  @IsIn(TEMPLATE_KEYS as unknown as string[], { message: "Modelo de mensagem inválido." })
  templateKey!: string;

  @IsOptional()
  @IsString()
  @MaxLength(NOTIFICATION_LIMITS.subject, { message: "O assunto tem no máximo 200 caracteres." })
  subject?: string;

  @IsString()
  @MaxLength(NOTIFICATION_LIMITS.body, { message: "A mensagem tem no máximo 4000 caracteres." })
  body!: string;

  /** Also «Notificação na app» for members whose contact email has a device. */
  @IsOptional()
  @IsBoolean({ message: "Opção de notificação na app inválida." })
  push?: boolean;
}

/** WhatsApp queue actions; email statuses come only from the mail worker. */
export const WHATSAPP_SETTABLE_STATUSES = [
  NotificationRecipientStatus.QUEUED,
  NotificationRecipientStatus.OPENED,
  NotificationRecipientStatus.MARKED_SENT,
] as const;

export class UpdateRecipientStatusDto {
  @IsIn(WHATSAPP_SETTABLE_STATUSES as unknown as string[], {
    message: "Estado inválido (QUEUED, OPENED ou MARKED_SENT).",
  })
  status!: NotificationRecipientStatus;
}
