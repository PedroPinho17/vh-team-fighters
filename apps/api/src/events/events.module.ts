import { Module } from "@nestjs/common";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { EventsController } from "./events.controller";
import { EventsService } from "./events.service";
import { PushModule } from "../push/push.module";

@Module({
  imports: [ContentTranslationsModule, PushModule],
  controllers: [EventsController],
  providers: [EventsService],
})
export class EventsModule {}
