import { Module } from "@nestjs/common";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { PostsController } from "./posts.controller";
import { PostsService } from "./posts.service";
import { PushModule } from "../push/push.module";

@Module({
  imports: [ContentTranslationsModule, PushModule],
  controllers: [PostsController],
  providers: [PostsService],
})
export class PostsModule {}
