import { Module } from "@nestjs/common";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { PeopleController } from "./people.controller";
import { PeopleService } from "./people.service";

@Module({
  imports: [ContentTranslationsModule],
  controllers: [PeopleController],
  providers: [PeopleService],
})
export class PeopleModule {}
