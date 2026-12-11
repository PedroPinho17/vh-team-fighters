import { Module } from "@nestjs/common";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { MediaModule } from "../media/media.module";
import { PeopleController } from "./people.controller";
import { PeopleService } from "./people.service";

@Module({
  imports: [ContentTranslationsModule, MediaModule],
  controllers: [PeopleController],
  providers: [PeopleService],
})
export class PeopleModule {}
