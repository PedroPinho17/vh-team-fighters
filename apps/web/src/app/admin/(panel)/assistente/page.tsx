"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch, ApiError } from "@/lib/admin-api";
import { isBackofficeRole, normalizeRole } from "@/lib/roles";
import {
  getPublicModules,
  PUBLIC_MODULE_DEFAULTS,
  type PublicModules,
} from "@/lib/modules";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import {
  assistantSuggestions,
  formatAssistantError,
  type AssistantReply,
  type ChatTurn,
} from "@/lib/assistant";

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function AdminAssistentePage() {
  const { data: session, isPending } = authClient.useSession();
  const [modules, setModules] = useState<PublicModules>(PUBLIC_MODULE_DEFAULTS);
  const [modulesReady, setModulesReady] = useState(false);
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [busy, setBusy] = useState(false);

  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const allowed = isBackofficeRole(role) && modules.admin_assistant;
  const editor = role === "EDITOR";
  const suggestions = useMemo(() => assistantSuggestions(modules, role), [modules, role]);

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

  async function submit(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setQuestion("");
    const userTurn: ChatTurn = { id: newId(), role: "user", text: trimmed };
    setTurns((prev) => [...prev, userTurn]);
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
        },
      ]);
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 500;
      const message = err instanceof Error ? err.message : "Erro";
      setTurns((prev) => [
        ...prev,
        {
          id: newId(),
          role: "assistant",
          text: formatAssistantError(status, message),
          toolsUsed: [],
          tables: [],
          error: true,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void submit(question);
  }

  if (isPending || !modulesReady || !session) {
    return <p className="text-sm text-muted">A carregar...</p>;
  }

  if (!allowed) {
    return (
      <div className="space-y-2">
        <h1 className="font-display text-5xl">Assistente</h1>
        <p className="rounded-md border border-line bg-panel p-4 text-sm text-cream/70">
          Não tens permissão para aceder a esta área, ou o módulo «admin_assistant» está
          desativado. Contacta um administrador se precisares de acesso.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-5xl">Assistente</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            {editor
              ? "Perguntas sobre horários, eventos, notícias, modalidades e patrocinadores. Sem dados financeiros nem fichas de atletas."
              : "Perguntas em português sobre atletas, sócios e pagamentos. As respostas usam só consultas de leitura à base de dados."}
          </p>
        </div>
        {turns.length > 0 && (
          <Button type="button" variant="secondary" size="sm" onClick={() => setTurns([])}>
            Limpar conversa
          </Button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {suggestions.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={busy}
            onClick={() => void submit(chip)}
            className="rounded-md border border-line-strong bg-panel px-3 py-2 text-left text-xs text-cream/75 transition hover:border-accent/50 hover:text-cream disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {!turns.length && (
          <p className="rounded-md border border-dashed border-line-strong bg-panel/60 p-4 text-sm text-muted">
            {editor
              ? "Escolhe uma sugestão ou pergunta sobre horários, eventos ou modalidades."
              : "Escolhe uma sugestão ou escreve a tua pergunta. Exemplo: «quantos atletas pagaram este mês?»"}
          </p>
        )}
        {turns.map((turn) => (
          <div
            key={turn.id}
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
            <p className="whitespace-pre-wrap leading-relaxed">{turn.text}</p>
            {turn.role === "assistant" && !turn.error && turn.toolsUsed.length > 0 && (
              <p className="mt-3 text-[11px] uppercase tracking-widest text-muted">
                Ferramentas: {turn.toolsUsed.join(", ")}
              </p>
            )}
            {turn.role === "assistant" &&
              turn.tables.map((table, idx) => (
                <div key={`${turn.id}-t-${idx}`} className="mt-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted">
                    {table.title}
                  </p>
                  <div className="overflow-x-auto rounded-lg border border-line bg-panel text-cream">
                    <table className="w-full min-w-[480px] text-left text-xs">
                      <thead className="bg-panel-2 text-xs uppercase tracking-wider text-muted">
                        <tr>
                          {table.columns.map((col) => (
                            <th key={col} className="px-2 py-2 font-medium">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {table.rows.map((row, rIdx) => (
                          <tr key={rIdx} className="border-t border-line hover:bg-row-hover">
                            {table.columns.map((col) => (
                              <td key={col} className="px-2 py-2 whitespace-nowrap">
                                {formatCell(row[col])}
                              </td>
                            ))}
                          </tr>
                        ))}
                        {!table.rows.length && (
                          <tr>
                            <td
                              colSpan={table.columns.length}
                              className="px-2 py-6 text-center text-muted"
                            >
                              Sem linhas.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
          </div>
        ))}
      </div>

      <form onSubmit={onSubmit} className="sticky bottom-4 space-y-3 rounded-md border border-line bg-panel p-4 shadow-lg shadow-black/40">
        <FieldLabel htmlFor="assistant-question">Pergunta</FieldLabel>
        <Textarea
          id="assistant-question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          rows={3}
          maxLength={500}
          placeholder="Escreve a tua pergunta…"
          className="border-line-strong bg-ink text-cream placeholder:text-muted"
          disabled={busy}
        />
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] text-muted">{question.trim().length}/500</p>
          <Button type="submit" disabled={busy || question.trim().length < 2}>
            {busy ? "A consultar…" : "Perguntar"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function formatCell(value: string | number | boolean | null | undefined): string {
  if (value == null) return "—";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  return String(value);
}
