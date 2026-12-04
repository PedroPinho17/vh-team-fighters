import { Module } from "@nestjs/common";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { PostsController } from "./posts.controller";
import { PostsService } from "./posts.service";

@Module({
  imports: [ContentTranslationsModule],
  controllers: [PostsController],
  providers: [PostsService],
})
export class PostsModule {}
