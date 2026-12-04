import { Module } from "@nestjs/common";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { EventsController } from "./events.controller";
import { EventsService } from "./events.service";

@Module({
  imports: [ContentTranslationsModule],
  controllers: [EventsController],
  providers: [EventsService],
})
export class EventsModule {}
