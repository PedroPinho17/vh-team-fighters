import { Module } from "@nestjs/common";
import { ModalitiesController } from "./modalities.controller";
import { ModalitiesService } from "./modalities.service";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { SiteContentModule } from "../site-content/site-content.module";

@Module({
  imports: [SiteContentModule, ContentTranslationsModule],
  controllers: [ModalitiesController],
  providers: [ModalitiesService],
})
export class ModalitiesModule {}
