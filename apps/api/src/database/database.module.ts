import { Global, Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { createTypeOrmOptions, entities } from "@vh/database";

@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        ...createTypeOrmOptions(),
        // Nest owns the runtime connection; migrations run via entrypoint / db:deploy.
        autoLoadEntities: false,
      }),
    }),
    TypeOrmModule.forFeature([...entities]),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
