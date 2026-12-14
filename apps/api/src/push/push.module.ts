import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { PUSH_QUEUE } from "./push.constants";
import { PushController } from "./push.controller";
import { PushNotificationsProcessor } from "./push.processor";
import { PushSender } from "./push-sender";
import { PushService } from "./push.service";
import { PUBLIC_PUSH_QUEUE } from "./public-push.constants";
import { PublicPushController } from "./public-push.controller";
import { PublicPushProcessor } from "./public-push.processor";
import { PublicPushService } from "./public-push.service";

/**
 * Web Push (VAPID):
 * - backoffice: device subscriptions, «Enviar teste» and the «Notificação na app» worker;
 * - public site: visitors' topics (events, news, association) and the announcement worker.
 */
@Module({
  imports: [BullModule.registerQueue({ name: PUSH_QUEUE }, { name: PUBLIC_PUSH_QUEUE })],
  controllers: [PushController, PublicPushController],
  providers: [
    PushService,
    PushSender,
    PushNotificationsProcessor,
    PublicPushService,
    PublicPushProcessor,
  ],
  exports: [PushService, PublicPushService],
})
export class PushModule {}
