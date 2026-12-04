import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { ContentTranslationResolver } from "../content-translations/content-translation.resolver";
import { PublicLocaleInterceptor } from "./public-locale.interceptor";
import { TranslateController } from "./translate.controller";
import { TranslateService } from "./translate.service";

@Module({
  controllers: [TranslateController],
  providers: [
    TranslateService,
    ContentTranslationResolver,
    PublicLocaleInterceptor,
    { provide: APP_INTERCEPTOR, useExisting: PublicLocaleInterceptor },
  ],
  exports: [TranslateService, ContentTranslationResolver],
})
export class TranslateModule {}
