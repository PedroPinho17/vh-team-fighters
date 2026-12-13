"use client";

import {
  FormEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch, ApiError } from "@/lib/admin-api";
import Link from "next/link";
import { can } from "@vh/shared";
import { normalizeRole } from "@/lib/roles";
import {
  getPublicModules,
  PUBLIC_MODULE_DEFAULTS,
  type PublicModules,
} from "@/lib/modules";
import { AssistantTableCard } from "@/components/admin/assistant-table-card";
import { AssistantSources } from "@/components/assistant-sources";
import { safeSources } from "@/lib/assistant-sources";
import { t } from "@/lib/i18n";
import { PublicChatMessage } from "@/components/public-chat-message";
import { Button } from "@/components/ui/button";
import {
  ASSISTANT_SESSION_KEY,
  assistantFollowUps,
} from "@/lib/admin-assistant-format";
import {
  assistantSuggestions,
  describeAssistantError,
  numbersUnverifiedNotice,
  type AssistantReply,
  type ChatTurn,
} from "@/lib/assistant";
import { handleAssistantQuestionKeyDown } from "@/lib/assistant-question-keydown";
import { ASSISTANT_QUESTION_MAX, assistantQuestionError } from "@/lib/admin-form-errors";
import { FieldError } from "@/components/ui/field";
import { fieldA11y } from "@/hooks/use-field-errors";

const MAX_QUESTION = ASSISTANT_QUESTION_MAX;
const QUESTION_ERROR_ID = "assistant-question-err";
const DOCS_COPY = t("pt").assistantDocuments;

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function readStoredTurns(): ChatTurn[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(ASSISTANT_SESSION_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isChatTurn);
  } catch {
    return [];
  }
}

function isChatTurn(value: unknown): value is ChatTurn {
  if (!value || typeof value !== "object") return false;
  const t = value as Record<string, unknown>;
  if (typeof t.id !== "string" || (t.role !== "user" && t.role !== "assistant")) return false;
  if (typeof t.text !== "string") return false;
  if (t.role === "assistant") {
    return Array.isArray(t.toolsUsed) && Array.isArray(t.tables);
  }
  return true;
}

export default function AdminAssistentePage() {
  const { data: session, isPending } = authClient.useSession();
  const [modules, setModules] = useState<PublicModules>(PUBLIC_MODULE_DEFAULTS);
  const [modulesReady, setModulesReady] = useState(false);
  const [question, setQuestion] = useState("");
  /** Shown under the question box (aria-invalid) instead of sending a too short / long question. */
  const [questionError, setQuestionError] = useState("");
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const allowed = can(role, "clube.assistente") && modules.admin_assistant;
  const editor = role === "EDITOR";
  const suggestions = useMemo(() => assistantSuggestions(modules, role), [modules, role]);
  const empty = turns.length === 0;

  useEffect(() => {
    getPublicModules()
      .then((m) => {
        setModules(m);
        setModulesReady(true);
      })
      .catch(() => {
        setModules(PUBLIC_MODULE_DEFAULTS);
        setModulesReady(true);
      });
  }, []);

  useEffect(() => {
    setTurns(readStoredTurns());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      if (!turns.length) {
        sessionStorage.removeItem(ASSISTANT_SESSION_KEY);
      } else {
        sessionStorage.setItem(ASSISTANT_SESSION_KEY, JSON.stringify(turns));
      }
    } catch {
      // sessionStorage may be unavailable; conversation still works in-memory.
    }
  }, [turns, hydrated]);

  useLayoutEffect(() => {
    if (!hydrated) return;
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, busy, hydrated]);

  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [question]);

  /** `retry` resends a question whose bubble is already in the conversation. */
  async function submit(text: string, retry = false) {
    const trimmed = text.trim();
    if (busy) return;
    if (!retry) {
      const problem = assistantQuestionError(text);
      if (problem) {
        setQuestionError(problem);
        composerRef.current?.focus();
        return;
      }
      setQuestionError("");
    } else if (!trimmed) {
      return;
    }
    setBusy(true);
    if (!retry) {
      setQuestion("");
      const userTurn: ChatTurn = { id: newId(), role: "user", text: trimmed };
      setTurns((prev) => [...prev, userTurn]);
    }
    try {
      const reply = await adminFetch<AssistantReply>("/api/admin/assistant/query", {
        method: "POST",
        body: JSON.stringify({ question: trimmed }),
      });
      setTurns((prev) => [
        ...prev,
        {
          id: newId(),
          role: "assistant",
          text: reply.answer,
          toolsUsed: reply.toolsUsed,
          tables: reply.tables ?? [],
          ...(reply.numbersUnverified?.length ? { numbersUnverified: reply.numbersUnverified } : {}),
          ...(safeSources(reply.sources).length ? { sources: safeSources(reply.sources) } : {}),
        },
      ]);
    } catch (err) {
      // Not an ApiError = the request never got an answer (offline / dropped): status 0.
      const status = err instanceof ApiError ? err.status : 0;
      const message = err instanceof Error ? err.message : "";
      const info = describeAssistantError(status, message);
      setTurns((prev) => [
        ...prev,
        {
          id: newId(),
          role: "assistant",
          text: info.text,
          toolsUsed: [],
          tables: [],
          error: true,
          retryable: info.retryable,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  /** Drop the error bubble and resend the question before it, without a second user bubble. */
  function retryTurn(turnId: string) {
    if (busy) return;
    const index = turns.findIndex((t) => t.id === turnId);
    const lastUser = [...turns.slice(0, Math.max(index, 0))].reverse().find((t) => t.role === "user");
    if (index < 0 || !lastUser) return;
    setTurns((prev) => prev.filter((t) => t.id !== turnId));
    void submit(lastUser.text, true);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void submit(question);
  }

  function clearConversation() {
    setTurns([]);
    setQuestion("");
    setQuestionError("");
    try {
      sessionStorage.removeItem(ASSISTANT_SESSION_KEY);
    } catch {
      // ignore
    }
  }

  if (isPending || !modulesReady || !session || !hydrated) {
    return <p className="text-sm text-muted">A carregar...</p>;
  }

  if (!allowed) {
    return (
      <div className="space-y-2">
        <h1 className="font-display text-4xl sm:text-5xl">Assistente</h1>
        <p className="rounded-md border border-line bg-panel p-4 text-sm text-cream/70">
          Não tens permissão para aceder a esta área, ou o assistente interno está desativado.
          Contacta um administrador se precisares de acesso.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-8rem)] max-w-4xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl">Assistente</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            {editor
              ? "Perguntas sobre horários, eventos, notícias, modalidades e patrocinadores. Sem dados financeiros nem fichas de atletas."
              : "Perguntas em português sobre atletas, sócios e pagamentos. As respostas usam só consultas de leitura à base de dados."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/assistente/acessos"
            className="inline-flex min-h-11 items-center rounded-md px-3 text-sm text-muted underline-offset-2 hover:text-cream hover:underline"
          >
            Que dados o assistente pode ler
          </Link>
          {!editor ? (
            <Link
              href="/admin/assistente/documentos"
              className="inline-flex min-h-11 items-center rounded-md px-3 text-sm text-muted underline-offset-2 hover:text-cream hover:underline"
            >
              {DOCS_COPY.openPage}
            </Link>
          ) : null}
          {turns.length > 0 && (
            <Button type="button" variant="secondary" size="sm" onClick={clearConversation}>
              Limpar conversa
            </Button>
          )}
        </div>
      </div>

      {empty && (
        <div className="flex flex-wrap gap-2">
          {suggestions.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={busy}
              onClick={() => void submit(chip)}
              className="min-h-11 rounded-md border border-line-strong bg-panel px-3 py-2 text-left text-xs text-cream/75 transition hover:border-accent/50 hover:text-cream disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-4">
        {empty && (
          <p className="rounded-md border border-dashed border-line-strong bg-panel/60 p-4 text-sm text-muted">
            {editor
              ? "Escolhe uma sugestão ou pergunta sobre horários, eventos ou modalidades."
              : "Escolhe uma sugestão ou escreve a tua pergunta. Exemplo: «quantos atletas pagaram este mês?»"}
          </p>
        )}

        <div className="flex flex-1 flex-col gap-4">
          {turns.map((turn, turnIndex) => {
            const prevUser =
              turn.role === "assistant"
                ? [...turns.slice(0, turnIndex)].reverse().find((t) => t.role === "user")
                : undefined;
            const followUps =
              turn.role === "assistant" && !turn.error
                ? assistantFollowUps({
                    toolsUsed: turn.toolsUsed,
                    tables: turn.tables,
                    lastQuestion: prevUser?.text,
                  })
                : [];

            return (
              <div key={turn.id} className="space-y-2">
                <div
                  className={
                    turn.role === "user"
                      ? "ml-auto max-w-[90%] rounded-md border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-cream"
                      : `max-w-[95%] rounded-md border px-4 py-3 text-sm ${
                          turn.error
                            ? "border-accent/40 bg-accent/10 text-cream"
                            : "border-line bg-panel text-cream/90"
                        }`
                  }
                >
                  {turn.role === "user" ? (
                    <p className="whitespace-pre-wrap leading-relaxed">{turn.text}</p>
                  ) : turn.error ? (
                    <div role="alert">
                      <p className="leading-relaxed">{turn.text}</p>
                      {turn.retryable && turnIndex === turns.length - 1 ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="mt-3"
                          disabled={busy}
                          onClick={() => retryTurn(turn.id)}
                        >
                          Tentar outra vez
                        </Button>
                      ) : null}
                    </div>
                  ) : (
                    <div className="leading-relaxed">
                      <PublicChatMessage text={turn.text} />
                      {numbersUnverifiedNotice(turn.numbersUnverified) ? (
                        <p className="mt-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
                          {numbersUnverifiedNotice(turn.numbersUnverified)}
                        </p>
                      ) : null}
                      <AssistantSources
                        sources={safeSources(turn.sources)}
                        title={DOCS_COPY.sourcesTitle}
                        pageShort={DOCS_COPY.pageShort}
                        opensNewWindow={DOCS_COPY.opensNewWindow}
                      />
                    </div>
                  )}
                  {turn.role === "assistant" &&
                    turn.tables.map((table, idx) => (
                      <AssistantTableCard key={`${turn.id}-t-${idx}`} table={table} />
                    ))}
                </div>
                {followUps.length > 0 && (
                  <div className="flex max-w-[95%] flex-wrap gap-2 pl-1">
                    {followUps.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        disabled={busy}
                        onClick={() => void submit(chip)}
                        className="rounded-full border border-line-strong bg-ink/50 px-3 py-1.5 text-[11px] text-cream/70 transition hover:border-accent/40 hover:text-cream disabled:opacity-50"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {busy && (
            <div
              className="flex max-w-[95%] items-center gap-2 rounded-md border border-line bg-panel px-4 py-3 text-sm text-muted"
              aria-live="polite"
            >
              <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-accent" />
              A analisar os dados…
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        noValidate
        className="sticky bottom-3 z-10 rounded-xl border border-line bg-panel/95 p-3 shadow-lg shadow-black/40 backdrop-blur"
      >
        <div className="flex items-end gap-2">
          <div className="relative min-w-0 flex-1">
            <textarea
              ref={composerRef}
              id="assistant-question"
              value={question}
              onChange={(e) => {
                setQuestion(e.target.value);
                setQuestionError("");
              }}
              onKeyDown={(e) =>
                handleAssistantQuestionKeyDown(e, {
                  busy,
                  value: question,
                  onSubmit: () => void submit(question),
                })
              }
              rows={1}
              maxLength={MAX_QUESTION}
              placeholder="Escreve a tua pergunta…"
              aria-label="Pergunta"
              {...fieldA11y(
                { question: questionError },
                "question",
                QUESTION_ERROR_ID,
                "assistant-question-count",
                "assistant-question-hint",
              )}
              className="max-h-40 min-h-[44px] w-full resize-none overflow-y-auto rounded-md border border-line-strong bg-ink px-3 py-2.5 text-sm text-cream placeholder:text-muted focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={busy}
            />
            <p
              id="assistant-question-count"
              className="pointer-events-none absolute bottom-1.5 right-2 text-[10px] tabular-nums text-muted/70"
            >
              {question.trim().length}/{MAX_QUESTION}
            </p>
          </div>
          <Button type="submit" disabled={busy} className="shrink-0">
            {busy ? "A consultar…" : "Perguntar"}
          </Button>
        </div>
        <FieldError id={QUESTION_ERROR_ID} className="mt-1.5">
          {questionError}
        </FieldError>
        <p id="assistant-question-hint" className="mt-1.5 text-[11px] text-muted/80">
          Enter para perguntar · Shift+Enter para nova linha
        </p>
      </form>
    </div>
  );
}
