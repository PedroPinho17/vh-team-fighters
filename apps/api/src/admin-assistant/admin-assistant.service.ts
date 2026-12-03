import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  OnModuleInit,
} from "@nestjs/common";
import { AuditService } from "../billing/audit.service";
import { RedisRateLimiter } from "../common/rate-limit";
import { LlmService } from "../llm/llm.service";
import { RedisService } from "../redis/redis.service";
import { ASSISTANT_TOOLS } from "./assistant-tool-defs";
import { AssistantToolsService } from "./assistant-tools.service";
import type { AssistantQueryResult, AssistantTable } from "./assistant.types";

const SYSTEM_PROMPT = `És o assistente de dados do backoffice VH Team Fighters.
Responde sempre em português europeu (pt-PT), de forma concisa e clara.
Nunca uses emojis.
Só podes responder com base nos resultados das ferramentas de leitura fornecidas.
Nunca inventes números, nomes ou estados.
Se os dados forem insuficientes, diz o que falta.
Nunca peças nem reveles emails, telefones, NIF, moradas ou notas internas.
Quando listares pessoas ou cobranças, resume e remete para a tabela estruturada.`;

@Injectable()
export class AdminAssistantService implements OnModuleInit {
  private limiter!: RedisRateLimiter;

  constructor(
    @Inject(LlmService) private readonly llm: LlmService,
    @Inject(AssistantToolsService) private readonly tools: AssistantToolsService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  onModuleInit() {
    // 20 pedidos / 10 min por utilizador admin; fallback em memória se Redis falhar.
    this.limiter = new RedisRateLimiter(this.redis.client, 20, 10 * 60 * 1000, "rl:admin-assistant");
  }

  async query(
    question: string,
    actor: { id: string; role: string },
  ): Promise<AssistantQueryResult> {
    if (!(await this.limiter.allow(actor.id))) {
      throw new HttpException(
        "Demasiados pedidos ao assistente. Espera alguns minutos e tenta novamente.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    this.llm.assertConfigured();

    const tables: AssistantTable[] = [];
    const { answer, toolsUsed } = await this.llm.chatWithTools({
      system: SYSTEM_PROMPT,
      user: question,
      tools: ASSISTANT_TOOLS,
      executeTool: async (name, args) => {
        const result = await this.tools.execute(name, args);
        if (result.table) tables.push(result.table);
        return result.forLlm;
      },
    });

    const rowCount = tables.reduce((sum, t) => sum + t.rows.length, 0);
    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "ADMIN_ASSISTANT_QUERY",
      entityType: "AdminAssistant",
      metadata: {
        questionLength: question.length,
        toolsUsed,
        rowCount,
      },
    });

    return {
      answer,
      toolsUsed,
      tables,
      generatedAt: new Date().toISOString(),
    };
  }
}
