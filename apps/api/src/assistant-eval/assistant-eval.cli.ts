/**
 * Runs the assistant evaluation against the real services (database + LLM).
 *
 *   pnpm --filter @vh/api eval:assistant                  # every question
 *   pnpm --filter @vh/api eval:assistant -- --only admin   # only the backoffice ones
 *   pnpm --filter @vh/api eval:assistant -- --only public-03,admin-10 --min 0.7 --pausa 8000
 *
 * Writes `eval/results/<data>.json` (not in git) and one line in `eval/history.csv`.
 * See `apps/api/eval/README.md`.
 */
process.env.TZ = "UTC";

import "reflect-metadata";
import "../env";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { Logger } from "@nestjs/common";
import { formatNumber, formatPercent } from "@vh/shared";
import { NestFactory } from "@nestjs/core";
import { getDataSourceToken } from "@nestjs/typeorm";
import type { DataSource } from "typeorm";
import { AppModule } from "../app.module";
import { AdminAssistantService } from "../admin-assistant/admin-assistant.service";
import { PublicChatService } from "../public-chat/public-chat.service";
import { AssistantSqlService } from "../assistant-sql/assistant-sql.service";
import { AssistantSqlExecutor } from "../assistant-sql/sql-executor";
import { validateAssistantSql } from "../assistant-sql/sql-validator";
import type { SqlAccess } from "../assistant-sql/sql-catalog";
import {
  HISTORY_HEADER,
  evalSetProblems,
  historyLine,
  runAssistantEval,
  selectItems,
  summarize,
  type EvalItem,
  type EvalItemResult,
  type EvalSet,
  type ReferenceOutcome,
} from "./assistant-eval";

// Runs from dist/assistant-eval (compiled by nest build: Nest needs the decorator metadata).
const EVAL_DIR = resolve(__dirname, "..", "..", "eval");
const ACTOR_ROLE = "SUPER_ADMIN";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const ALLOW_ALL = { allow: async () => true };

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** The LLM provider limits requests per minute and has short outages: retry 429 and 503. */
async function retried<T>(ask: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await ask();
    } catch (error) {
      const status = (error as { getStatus?: () => number }).getStatus?.();
      if ((status !== 429 && status !== 503) || attempt >= 3) throw error;
      await sleep(20_000 * (attempt + 1));
    }
  }
}

async function main(): Promise<number> {
  if (!process.env.LLM_API_KEY?.trim()) {
    console.error("Falta LLM_API_KEY no .env: a avaliação faz perguntas reais ao modelo.");
    return 2;
  }
  const set = JSON.parse(readFileSync(resolve(EVAL_DIR, "assistant-questions.json"), "utf8")) as EvalSet;
  const problems = evalSetProblems(set);
  if (problems.length) {
    console.error(`Conjunto de perguntas inválido:\n- ${problems.join("\n- ")}`);
    return 2;
  }
  const only = (arg("only") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const min = Number(arg("min") ?? "0.8");
  const pauseMs = Number(arg("pausa") ?? "4000");
  const items = selectItems(set.items, only);
  if (!items.length) {
    console.error("Nenhuma pergunta corresponde a --only.");
    return 2;
  }

  Logger.overrideLogger(["error"]);
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ["error"] });
  try {
    const admin = app.get(AdminAssistantService, { strict: false });
    const publicChat = app.get(PublicChatService, { strict: false });
    const sql = app.get(AssistantSqlService, { strict: false });
    const executor = app.get(AssistantSqlExecutor, { strict: false });
    const dataSource = app.get<DataSource>(getDataSourceToken(), { strict: false });

    // The run asks dozens of questions in a row: the per-user / per-IP / daily limits stay
    // in force for real users, but not for this process.
    Object.assign(admin, { limiter: ALLOW_ALL });
    Object.assign(publicChat, { ipLimiter: ALLOW_ALL, allowDaily: async () => true });

    const actorRows = (await dataSource.query(`SELECT id FROM "user" WHERE role = $1 ORDER BY "createdAt" LIMIT 1`, [
      ACTOR_ROLE,
    ])) as Array<{ id: string }>;
    const actor = { id: actorRows[0]?.id ?? "assistant-eval", role: ACTOR_ROLE };

    const adminAccess = await sql.accessForRole(ACTOR_ROLE);
    const publicAccess = await sql.publicAccess();

    const reference = async (item: EvalItem): Promise<ReferenceOutcome> => {
      const access: SqlAccess | null = item.assistant === "admin" ? adminAccess : publicAccess;
      if (!access) return { skip: "o assistente não tem acesso a dados para este perfil" };
      const checked = await validateAssistantSql(item.reference!.sql, access);
      if (!checked.ok) return { skip: `referência indisponível aqui (${checked.reason})` };
      const result = await executor.run(checked.wrapped, access, checked.limit);
      return { rows: result.rows };
    };

    const startedAt = new Date();
    const models = `${process.env.LLM_MODEL_ADMIN?.trim() || "padrão"}|${process.env.LLM_MODEL_PUBLIC?.trim() || "padrão"}`;
    mkdirSync(resolve(EVAL_DIR, "results"), { recursive: true });
    const file = resolve(EVAL_DIR, "results", `${startedAt.toISOString().replace(/[:.]/g, "-")}.json`);
    // Saved after every question: an interrupted run still leaves what it measured.
    const save = (results: EvalItemResult[], done: boolean) =>
      writeFileSync(
        file,
        `${JSON.stringify({ startedAt: startedAt.toISOString(), models, only, done, summary: summarize(results), results }, null, 2)}\n`,
      );
    const partial: EvalItemResult[] = [];
    console.log(`A avaliar ${items.length} perguntas…\n`);
    const results = await runAssistantEval(
      items,
      {
        askAdmin: async (question) => {
          const r = await retried(() => admin.query(question, actor));
          return { answer: r.answer, toolsUsed: r.toolsUsed };
        },
        askPublic: async (question, lang) => {
          const r = await retried(() => publicChat.chat({ message: question, locale: lang }, "127.0.0.1"));
          return { answer: r.reply };
        },
        reference,
        beforeAsk: () => sleep(pauseMs),
      },
      (result) => {
        printResult(result);
        partial.push(result);
        save(partial, false);
      },
    );

    const summary = summarize(results);
    console.log(
      `\nCertas ${summary.pass} · erradas ${summary.fail} · erros ${summary.error} · ignoradas ${summary.skip}` +
        ` · taxa ${formatPercent(summary.rate)} (mínimo ${formatPercent(min)})`,
    );
    for (const [key, c] of Object.entries(summary.byCategory)) console.log(`  ${key}: ${c.pass}/${c.scored}`);

    save(results, true);
    const history = resolve(EVAL_DIR, "history.csv");
    if (!existsSync(history)) writeFileSync(history, `${HISTORY_HEADER}\n`);
    appendFileSync(history, `${historyLine(startedAt.toISOString(), models, summary)}\n`);
    console.log(`\nResultados: ${file}`);
    return summary.rate + 1e-9 >= min ? 0 : 1;
  } finally {
    await app.close();
  }
}

function printResult(r: EvalItemResult): void {
  const mark = { pass: "OK  ", fail: "FALHA", skip: "—   ", error: "ERRO " }[r.status];
  const time = r.ms !== undefined ? ` (${formatNumber(r.ms / 1000, { maximumFractionDigits: 1 })} s)` : "";
  console.log(`${mark} ${r.id}${time}${r.reason ? ` — ${r.reason}` : ""}`);
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error instanceof Error ? error.stack ?? error.message : error);
    process.exit(1);
  },
);
