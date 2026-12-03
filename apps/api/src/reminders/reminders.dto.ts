import { IsBoolean, IsInt, IsOptional, Max, Min } from "class-validator";

export class RunRemindersDto {
  /** Charges due within this many days (inclusive) get a BEFORE_DUE reminder. Default 3. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  daysBeforeDue?: number;

  /** Count what would be sent without enqueueing anything. */
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}
