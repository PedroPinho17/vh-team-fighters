import { Body, Controller, Inject, Post, Req, UseGuards } from "@nestjs/common";
import { RequireModule } from "../modules/module.decorator";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { clientIp } from "../common/rate-limit";
import { PublicChatDto } from "./public-chat.dto";
import { PublicChatService } from "./public-chat.service";

@Controller()
export class PublicChatController {
  constructor(
    @Inject(PublicChatService) private readonly publicChat: PublicChatService,
  ) {}

  @Post("api/public/chat")
  @UseGuards(ModuleFlagGuard)
  @RequireModule("public_chat")
  chat(@Body() dto: PublicChatDto, @Req() req: Parameters<typeof clientIp>[0]) {
    return this.publicChat.chat(dto, clientIp(req));
  }
}
