import { Global, Module } from "@nestjs/common";
import { LlmService, resolveLlmConfig } from "./llm.service";

@Global()
@Module({
  providers: [
    {
      provide: LlmService,
      useFactory: () => new LlmService(resolveLlmConfig()),
    },
  ],
  exports: [LlmService],
})
export class LlmModule {}
