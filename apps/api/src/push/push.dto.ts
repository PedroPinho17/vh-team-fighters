import { Type } from "class-transformer";
import { IsNotEmpty, IsNumber, IsOptional, IsString, Matches, MaxLength, ValidateNested } from "class-validator";

const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/;

export class PushKeysDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @Matches(BASE64URL, { message: "Chave inválida." })
  p256dh!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(BASE64URL, { message: "Chave inválida." })
  auth!: string;
}

/** PushSubscription.toJSON() from the browser (expirationTime is ignored). */
export class PushSubscribeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  @Matches(/^https:\/\//, { message: "Endereço de notificações inválido." })
  endpoint!: string;

  @ValidateNested()
  @Type(() => PushKeysDto)
  keys!: PushKeysDto;

  /** Sent by some browsers (usually null); not stored. */
  @IsOptional()
  @IsNumber()
  expirationTime?: number | null;
}

export class PushUnsubscribeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  endpoint!: string;
}
