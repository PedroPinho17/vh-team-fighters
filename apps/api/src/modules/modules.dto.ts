import { IsBoolean } from "class-validator";

export class UpdateModuleFlagDto {
  @IsBoolean()
  enabled!: boolean;
}
