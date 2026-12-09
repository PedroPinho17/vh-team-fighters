import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { PUSH_QUEUE } from "./push.constants";
import { PushController } from "./push.controller";
import { PushNotificationsProcessor } from "./push.processor";
import { PushSender } from "./push-sender";
import { PushService } from "./push.service";

/** Web Push (VAPID): device subscriptions, «Enviar teste» and the «Notificação na app» worker. */
@Module({
  imports: [BullModule.registerQueue({ name: PUSH_QUEUE })],
  controllers: [PushController],
  providers: [PushService, PushSender, PushNotificationsProcessor],
  exports: [PushService],
})
export class PushModule {}
