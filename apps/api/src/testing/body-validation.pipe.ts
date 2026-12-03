import {
  type ArgumentMetadata,
  type PipeTransform,
  type Type,
  ValidationPipe,
} from "@nestjs/common";

/**
 * TEST HELPER. Vitest compiles with esbuild, which does not emit decorator type
 * metadata, so Nest's ValidationPipe cannot see the @Body() DTO class and skips
 * validation in HTTP specs. This pipe runs the same ValidationPipe options as
 * main.ts on request bodies, with the expected DTO given explicitly — so HTTP
 * specs get the real 400 responses production returns.
 */
export class BodyValidationPipe implements PipeTransform {
  private readonly pipe: ValidationPipe;

  constructor(dto: Type<unknown>) {
    this.pipe = new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      expectedType: dto,
    });
  }

  transform(value: unknown, metadata: ArgumentMetadata) {
    return metadata.type === "body" ? this.pipe.transform(value, metadata) : value;
  }
}
