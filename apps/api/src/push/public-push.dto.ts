import { Type } from "class-transformer";
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateNested } from "class-validator";
import { PushSubscribeDto } from "./push.dto";
import { PUBLIC_PUSH_LOCALES } from "./public-push.copy";

/** What the visitor follows. A topic whose module is off is stored but never used. */
export class PublicPushTopicsDto {
  @IsBoolean()
  events!: boolean;

  @IsBoolean()
  news!: boolean;

  @IsBoolean()
  association!: boolean;
}

/** Subscribe or change preferences: the browser subscription, the topics and the language. */
export class PublicPushSubscribeDto {
  @ValidateNested()
  @Type(() => PushSubscribeDto)
  subscription!: PushSubscribeDto;

  @ValidateNested()
  @Type(() => PublicPushTopicsDto)
  topics!: PublicPushTopicsDto;

  @IsOptional()
  @IsIn(PUBLIC_PUSH_LOCALES)
  locale?: string;
}

/** Read or forget a subscription: the endpoint is what identifies this browser. */
export class PublicPushEndpointDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  endpoint!: string;
}
