import { Module } from "@nestjs/common";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { GalleryController } from "./gallery.controller";
import { GalleryService } from "./gallery.service";

@Module({
  imports: [ContentTranslationsModule],
  controllers: [GalleryController],
  providers: [GalleryService],
})
export class GalleryModule {}
