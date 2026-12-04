import { Module } from "@nestjs/common";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { HomeController } from "./home.controller";
import { HomeService } from "./home.service";

@Module({
  imports: [ContentTranslationsModule],
  controllers: [HomeController],
  providers: [HomeService],
})
export class HomeModule {}
