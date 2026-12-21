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
import { BarChart3, Bot, CircleCheck, CreditCard, FileText, Inbox, Lock, Mail } from "lucide-react";
import { can } from "@vh/shared";
import { normalizeRole } from "@/lib/roles";
import {
  getPublicModules,
  PUBLIC_MODULE_DEFAULTS,
  type PublicModules,
} from "@/lib/modules";
import { AssistantTableCard } from "@/components/admin/assistant-table-card";
import { AssistantTablePicker } from "@/components/admin/assistant-table-picker";
import { fetchChatViews, type ChatView } from "@/lib/assistant-access";
import { AssistantSources } from "@/components/assistant-sources";
import { safeSources } from "@/lib/assistant-sources";
import { BACKOFFICE_COPY } from "@/lib/i18n/backoffice";
import { localize } from "@/lib/i18n/pack";
import { PublicChatMessage } from "@/components/public-chat-message";
import { Button } from "@/components/ui/button";
import {
  ASSISTANT_SESSION_KEY,
  assistantFollowUps,
  downloadAssistantCsv,
} from "@/lib/admin-assistant-format";
import { assistantActions, assistantToolLabel, readQueriesLabel } from "@/lib/admin-assistant-actions";
import {
  conversationTitle,
  readRecentConversations,
  rememberConversation,
  writeRecentConversations,
  type RecentConversation,
} from "@/lib/admin-assistant-history";
import {
  assistantSuggestionGroups,
  describeAssistantError,
  type AssistantSuggestionIcon,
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
const DOCS_COPY = localize(BACKOFFICE_COPY.assistantDocuments, "pt");
const CONVERSATION_ID_KEY = `${ASSISTANT_SESSION_KEY}:id`;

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
  const suggestionGroups = useMemo(() => assistantSuggestionGroups(modules, role), [modules, role]);
  const userId = session?.user?.id ?? null;
  const [conversationId, setConversationId] = useState(() => newId());
  const [recents, setRecents] = useState<RecentConversation[]>([]);
  /** Tables this profile's assistant may read now (empty: no «Tabelas» chooser). */
  const [chatViews, setChatViews] = useState<ChatView[]>([]);
  /** Tables chosen for the next questions; none = every allowed table. */
  const [selectedViews, setSelectedViews] = useState<string[]>([]);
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
    try {
      const storedId = sessionStorage.getItem(CONVERSATION_ID_KEY);
      if (storedId) setConversationId(storedId);
    } catch {
      // ignore
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    setRecents(readRecentConversations(userId));
  }, [userId]);

  // Members (EDITOR) have no SQL tables. Anyone else: their own tables, or no chooser on failure.
  useEffect(() => {
    if (!allowed || editor || !role) return;
    let cancelled = false;
    void fetchChatViews(role).then((views) => {
      if (cancelled) return;
      setChatViews(views);
      const names = new Set(views.map((v) => v.name));
      setSelectedViews((prev) => prev.filter((n) => names.has(n)));
    });
    return () => {
      cancelled = true;
    };
  }, [allowed, editor, role]);

  // The open conversation goes to the top of «Conversas recentes» (its first question only).
  useEffect(() => {
    if (!hydrated) return;
    try {
      sessionStorage.setItem(CONVERSATION_ID_KEY, conversationId);
    } catch {
      // ignore
    }
    const first = turns.find((t) => t.role === "user");
    if (!first || !userId) return;
    setRecents((prev) => {
      if (prev[0]?.id === conversationId) return prev;
      const next = rememberConversation(prev, {
        id: conversationId,
        title: conversationTitle(first.text),
        updatedAt: new Date().toISOString(),
      });
      writeRecentConversations(userId, next);
      return next;
    });
  }, [turns, conversationId, hydrated, userId]);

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
    // Grows with the text up to 4 lines (20 px each + padding), then scrolls.
    el.style.height = `${Math.min(el.scrollHeight, 104)}px`;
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
        // No choice: `views` is left out and every allowed table is used.
        body: JSON.stringify({ question: trimmed, ...(selectedViews.length ? { views: selectedViews } : {}) }),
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
      const body = err instanceof ApiError ? (err.body as { code?: unknown } | null) : null;
      const code = typeof body?.code === "string" ? body.code : undefined;
      const info = describeAssistantError(status, message, code);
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

  /** «+ Nova conversa»: empty conversation with a new id (the old one stays in the recent list). */
  function newConversation() {
    clearConversation();
    setConversationId(newId());
    composerRef.current?.focus();
  }

  /**
   * A recent conversation is asked again (answers are never stored). It keeps its id, so it
   * moves to the top of «Conversas recentes» instead of being listed twice.
   */
  function reopenRecent(entry: RecentConversation) {
    if (busy) return;
    clearConversation();
    setConversationId(entry.id);
    void submit(entry.title);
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

  const headerLink =
    "inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-md border border-line-strong px-3.5 text-sm text-cream/85 transition hover:bg-white/5 hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

  return (
    <div className="mx-auto grid max-w-[1200px] gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="flex min-h-[calc(100dvh-9rem)] min-w-0 flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-4xl sm:text-5xl">Assistente</h1>
            <p className="mt-2 max-w-xl text-sm text-muted">
              {editor
                ? "Pergunta sobre horários, eventos, notícias, modalidades e patrocinadores. Só lê dados — nunca altera nada."
                : "Pergunta sobre atletas, sócios e pagamentos. Só lê dados — nunca altera nada."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/admin/assistente/acessos" className={headerLink}>
              <Lock className="h-4 w-4" aria-hidden />O que pode ler
            </Link>
            {!editor ? (
              <Link href="/admin/assistente/documentos" className={headerLink}>
                <FileText className="h-4 w-4" aria-hidden />
                Documentos
              </Link>
            ) : null}
            <button
              type="button"
              onClick={newConversation}
              disabled={busy}
              className="inline-flex h-11 items-center whitespace-nowrap rounded-md bg-panel-2 px-3.5 text-sm font-semibold text-cream transition hover:bg-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
            >
              + Nova conversa
            </button>
          </div>
        </div>

        {/* Narrow screens: the suggestions come above the conversation, as pills. */}
        {suggestionGroups.length ? (
          <div className="flex gap-2 overflow-x-auto pb-1 lg:hidden" role="group" aria-label="Sugestões">
            {suggestionGroups.flatMap((g) => g.items).map((s) => (
              <button
                key={s.text}
                type="button"
                disabled={busy}
                onClick={() => void submit(s.text)}
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-line-strong bg-panel px-3.5 text-sm text-cream/85 transition hover:border-accent/50 hover:text-cream disabled:opacity-50"
              >
                <SuggestionIcon icon={s.icon} />
                {s.text}
              </button>
            ))}
          </div>
        ) : null}

        <div className="flex min-h-0 flex-1 flex-col gap-4" data-testid="assistant-messages" aria-live="polite">
          {empty ? (
            <p className="rounded-md border border-dashed border-line-strong bg-panel/60 p-4 text-sm text-muted">
              {editor
                ? "Escolhe uma sugestão ou pergunta sobre horários, eventos ou modalidades."
                : "Escolhe uma sugestão ou escreve a tua pergunta. Exemplo: «quantos atletas pagaram este mês?»"}
            </p>
          ) : null}

          {turns.map((turn, turnIndex) => {
            if (turn.role === "user") {
              return (
                <div
                  key={turn.id}
                  className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-lg bg-accent px-4 py-2.5 text-sm leading-relaxed text-white"
                >
                  {turn.text}
                </div>
              );
            }
            const prevUser = [...turns.slice(0, turnIndex)].reverse().find((t) => t.role === "user");
            const followUps = !turn.error
              ? assistantFollowUps({ toolsUsed: turn.toolsUsed, tables: turn.tables, lastQuestion: prevUser?.text })
              : [];
            return (
              <div key={turn.id} className="space-y-2">
                <div className="flex max-w-[95%] items-start gap-3">
                  <span
                    aria-hidden
                    className="mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line-strong bg-panel text-accent-bright"
                  >
                    <Bot className="h-4 w-4" />
                  </span>
                  <div
                    className={`min-w-0 flex-1 rounded-xl border px-4 py-3 text-sm ${
                      turn.error ? "border-accent/40 bg-accent/10 text-cream" : "border-line bg-panel text-cream/90"
                    }`}
                  >
                    {turn.error ? (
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
                      <AssistantAnswer turn={turn} />
                    )}
                  </div>
                </div>
                {followUps.length > 0 && (
                  <div className="flex max-w-[95%] flex-wrap gap-2 pl-12">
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
            <div className="flex max-w-[95%] items-center gap-3">
              <span aria-hidden className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line-strong bg-panel text-accent-bright">
                <Bot className="h-4 w-4" />
              </span>
              <p className="flex items-center gap-2 rounded-xl border border-line bg-panel px-4 py-3 text-sm text-muted" role="status">
                <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-accent motion-reduce:animate-none" />
                A analisar os dados…
              </p>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={onSubmit}
          noValidate
          className="sticky bottom-3 z-10 rounded-xl border border-line-strong bg-panel/95 p-3 shadow-lg shadow-black/40 backdrop-blur"
        >
          <AssistantTablePicker views={chatViews} selected={selectedViews} onChange={setSelectedViews} />
          <div className="flex items-end gap-3">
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
              className="max-h-[104px] min-h-[44px] min-w-0 flex-1 resize-none overflow-y-auto bg-transparent px-1 py-2.5 text-sm leading-5 text-cream placeholder:text-muted focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              disabled={busy}
            />
            <Button type="submit" disabled={busy} className="shrink-0">
              {busy ? "A consultar…" : "Perguntar"}
            </Button>
          </div>
          <FieldError id={QUESTION_ERROR_ID} className="mt-1.5">
            {questionError}
          </FieldError>
          <div className="mt-1.5 flex items-center justify-between gap-3 px-1 text-[11px] text-muted/80">
            <p id="assistant-question-hint">Enter para perguntar · Shift+Enter para nova linha</p>
            <p id="assistant-question-count" className="tabular-nums">
              {question.length}/{MAX_QUESTION}
            </p>
          </div>
        </form>
      </div>

      <aside className="hidden min-w-0 flex-col gap-8 border-l border-line pl-6 lg:flex" aria-label="Sugestões e conversas recentes">
        {suggestionGroups.length ? (
          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Sugestões</h2>
            {suggestionGroups.map((group) => (
              <div key={group.theme} className="mt-4">
                <h3 className="text-sm font-semibold text-cream/85">{group.theme}</h3>
                <ul className="mt-2 space-y-2">
                  {group.items.map((s) => (
                    <li key={s.text}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void submit(s.text)}
                        className="flex min-h-11 w-full items-center gap-3 rounded-lg border border-line-strong bg-panel px-3.5 py-2.5 text-left text-sm text-cream/90 transition hover:border-accent/50 hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                      >
                        <SuggestionIcon icon={s.icon} />
                        {s.text}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : null}

        <div className="mt-auto">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Conversas recentes</h2>
          {recents.length ? (
            <ul className="mt-3 space-y-1" aria-label="Conversas recentes">
              {recents.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    disabled={busy || c.id === conversationId}
                    aria-current={c.id === conversationId ? "true" : undefined}
                    onClick={() => reopenRecent(c)}
                    title={c.id === conversationId ? "Conversa atual" : "Perguntar outra vez"}
                    className="w-full truncate rounded-md px-2 py-1.5 text-left text-sm text-cream/80 transition hover:bg-white/5 hover:text-cream disabled:cursor-default disabled:text-cream disabled:hover:bg-transparent"
                  >
                    {c.title}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted">Ainda sem conversas neste dispositivo.</p>
          )}
        </div>
      </aside>
    </div>
  );
}

function SuggestionIcon({ icon }: { icon: AssistantSuggestionIcon }) {
  const Icon = { payments: CreditCard, chart: BarChart3, members: CircleCheck, enrollments: Inbox, content: FileText }[icon];
  return <Icon className="h-4 w-4 shrink-0 text-accent-bright" aria-hidden />;
}

type AnswerTurn = Extract<ChatTurn, { role: "assistant" }>;

/** Summary (markdown), table, actions that only navigate or download, and how it was found. */
function AssistantAnswer({ turn }: { turn: AnswerTurn }) {
  const actions = assistantActions(turn);
  const queries = turn.tables.filter((t) => t.sql);
  const steps = Math.max(turn.toolsUsed.length, queries.length);
  const actionClass =
    "inline-flex h-10 items-center gap-2 rounded-md border border-line-strong px-3 text-sm font-semibold text-cream transition hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
  return (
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
      {turn.tables.map((table, idx) => (
        <AssistantTableCard key={`${turn.id}-t-${idx}`} table={table} embedded />
      ))}
      {actions.open || actions.csv.length || actions.reminderHref ? (
        <div className="mt-3 flex flex-wrap gap-2" data-testid="assistant-actions">
          {actions.open ? (
            <Link href={actions.open.href} className={actionClass}>
              <CreditCard className="h-4 w-4" aria-hidden />
              Abrir em {actions.open.module}
            </Link>
          ) : null}
          {actions.csv.map((table, idx) => (
            <button
              key={`csv-${idx}`}
              type="button"
              className={actionClass}
              onClick={() => downloadAssistantCsv(table)}
            >
              {actions.csv.length > 1 ? `Exportar CSV (${table.title})` : "Exportar CSV"}
            </button>
          ))}
          {actions.reminderHref ? (
            <Link href={actions.reminderHref} className={actionClass}>
              <Mail className="h-4 w-4" aria-hidden />
              Preparar lembrete por email
            </Link>
          ) : null}
        </div>
      ) : null}
      {steps > 0 ? (
        <details className="mt-3 text-xs text-muted">
          <summary className="cursor-pointer select-none hover:text-cream">
            Como cheguei a esta resposta · {readQueriesLabel(steps)}
          </summary>
          <p className="mt-2">Consultas usadas: {turn.toolsUsed.map(assistantToolLabel).join(" · ") || "—"}.</p>
          {queries.map((table, i) => (
            <pre
              key={`sql-${i}`}
              className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md border border-line bg-ink/60 px-3 py-2 font-mono text-[11px] text-cream/80"
            >
              {table.sql}
            </pre>
          ))}
        </details>
      ) : null}
    </div>
  );
}
