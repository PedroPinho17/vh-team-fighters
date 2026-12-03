"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch, ApiError } from "@/lib/admin-api";
import { isAdminOrAbove, normalizeRole } from "@/lib/roles";
import {
  getPublicModules,
  PUBLIC_MODULE_DEFAULTS,
  type PublicModules,
} from "@/lib/modules";
import { Button } from "@/components/ui/button";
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
  const allowed = isAdminOrAbove(role) && modules.admin_assistant;
  const suggestions = useMemo(() => assistantSuggestions(modules), [modules]);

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
    return <p className="text-sm text-cream/50">A carregar...</p>;
  }

  if (!allowed) {
    return (
      <div className="space-y-2">
        <h1 className="font-display text-5xl">Assistente</h1>
        <p className="rounded-md border border-white/10 bg-[#171b21] p-4 text-sm text-cream/70">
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
          <p className="mt-2 max-w-xl text-sm text-cream/50">
            Perguntas em português sobre atletas, sócios e pagamentos. As respostas usam só
            consultas de leitura à base de dados.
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
            className="rounded-md border border-white/15 bg-[#171b21] px-3 py-2 text-left text-xs text-cream/75 transition hover:border-accent/50 hover:text-cream disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {!turns.length && (
          <p className="rounded-md border border-dashed border-white/15 bg-[#171b21]/60 p-4 text-sm text-cream/45">
            Escolhe uma sugestão ou escreve a tua pergunta. Exemplo: «quantos atletas pagaram
            este mês?»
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
                      : "border-white/10 bg-[#171b21] text-cream/90"
                  }`
            }
          >
            <p className="whitespace-pre-wrap leading-relaxed">{turn.text}</p>
            {turn.role === "assistant" && !turn.error && turn.toolsUsed.length > 0 && (
              <p className="mt-3 text-[11px] uppercase tracking-widest text-cream/40">
                Ferramentas: {turn.toolsUsed.join(", ")}
              </p>
            )}
            {turn.role === "assistant" &&
              turn.tables.map((table, idx) => (
                <div key={`${turn.id}-t-${idx}`} className="mt-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-cream/50">
                    {table.title}
                  </p>
                  <div className="overflow-x-auto border border-ink/10 bg-white text-ink">
                    <table className="w-full min-w-[480px] text-left text-xs">
                      <thead className="bg-ink text-cream">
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
                          <tr key={rIdx} className="border-t border-ink/10">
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
                              className="px-2 py-6 text-center text-ink/45"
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

      <form onSubmit={onSubmit} className="sticky bottom-4 space-y-3 rounded-md border border-white/10 bg-[#0c0e12]/95 p-4 backdrop-blur">
        <Textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          rows={3}
          maxLength={500}
          placeholder="Escreve a tua pergunta…"
          className="border-white/15 bg-ink text-cream placeholder:text-cream/35"
          disabled={busy}
        />
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] text-cream/40">{question.trim().length}/500</p>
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
