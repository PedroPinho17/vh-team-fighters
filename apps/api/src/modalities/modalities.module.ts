import { Module } from "@nestjs/common";
import { ModalitiesController } from "./modalities.controller";
import { ModalitiesService } from "./modalities.service";
import { SiteContentModule } from "../site-content/site-content.module";

@Module({
  imports: [SiteContentModule],
  controllers: [ModalitiesController],
  providers: [ModalitiesService],
})
export class ModalitiesModule {}
