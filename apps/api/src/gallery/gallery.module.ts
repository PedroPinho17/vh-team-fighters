import { Module } from "@nestjs/common";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { MediaModule } from "../media/media.module";
import { GalleryController } from "./gallery.controller";
import { GalleryService } from "./gallery.service";
import { GalleryAlbumsController } from "./gallery-albums.controller";
import { GalleryAlbumsService } from "./gallery-albums.service";

@Module({
  imports: [ContentTranslationsModule, MediaModule],
  controllers: [GalleryController, GalleryAlbumsController],
  providers: [GalleryService, GalleryAlbumsService],
})
export class GalleryModule {}
