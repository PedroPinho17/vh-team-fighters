"use client";

import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  PUBLIC_CHAT_QUICK_QUESTIONS,
  postPublicChat,
  shouldShowPublicChatWidget,
  type PublicChatTurn,
} from "@/lib/public-chat";

type Props = {
  enabled: boolean;
};

export function PublicChatWidget({ enabled }: Props) {
  const pathname = usePathname();
  if (!shouldShowPublicChatWidget(enabled, pathname)) return null;
  return <PublicChatWidgetPanel />;
}

function PublicChatWidgetPanel() {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState<PublicChatTurn[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
    inputRef.current?.focus();
  }, [open, messages, loading]);

  async function send(text: string) {
    const message = text.trim();
    if (message.length < 2 || loading) return;

    setError("");
    setInput("");
    const nextUser: PublicChatTurn = { role: "user", content: message };
    const historyForApi = messages;
    setMessages((prev) => [...prev, nextUser]);
    setLoading(true);

    try {
      const result = await postPublicChat({ message, history: historyForApi });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setMessages((prev) => [...prev, { role: "assistant", content: result.reply }]);
    } catch {
      setError("Não foi possível obter resposta. Tenta novamente ou visita /contactos.");
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(input);
  }

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {open ? (
        <section
          id={panelId}
          role="dialog"
          aria-label="Assistente VH Team Fighters"
          className="pointer-events-auto flex w-[min(100vw-2rem,22rem)] flex-col overflow-hidden rounded-xl border border-[#2a3038] bg-[#161a20] shadow-[0_12px_40px_rgba(0,0,0,0.45)]"
        >
          <header className="flex items-start justify-between gap-3 border-b border-[#2a3038] bg-[#0d0f12] px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-[#f3efe6]">Assistente VH Team Fighters</p>
              <p className="mt-1 text-xs leading-snug text-[#9aa0a8]">
                Informações públicas do clube — horários, modalidades e contactos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md px-2 py-1 text-sm text-[#9aa0a8] transition hover:bg-[#1c2129] hover:text-[#f3efe6]"
              aria-label="Fechar chat"
            >
              Fechar
            </button>
          </header>

          <div className="flex flex-wrap gap-2 border-b border-[#2a3038] px-3 py-2">
            {PUBLIC_CHAT_QUICK_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => void send(q)}
                className="rounded-md border border-[#2a3038] bg-[#0d0f12] px-2.5 py-1 text-left text-[11px] leading-snug text-[#f3efe6] transition hover:border-[#e11d2e]/50 disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          <div
            ref={listRef}
            className="flex max-h-64 min-h-[10rem] flex-col gap-2 overflow-y-auto px-3 py-3"
            aria-live="polite"
          >
            {messages.length === 0 && !error ? (
              <p className="text-xs text-[#9aa0a8]">
                Pergunta sobre modalidades, horários, localização ou como te inscreveres.
              </p>
            ) : null}
            {messages.map((m, i) => (
              <div
                key={`${m.role}-${i}-${m.content.slice(0, 12)}`}
                className={
                  m.role === "user"
                    ? "ml-6 rounded-lg bg-[#e11d2e] px-3 py-2 text-sm text-[#f3efe6]"
                    : "mr-4 rounded-lg bg-[#0d0f12] px-3 py-2 text-sm text-[#f3efe6]"
                }
              >
                {m.content}
              </div>
            ))}
            {loading ? (
              <p className="text-xs text-[#9aa0a8]">A pensar…</p>
            ) : null}
            {error ? (
              <p className="rounded-lg border border-[#e11d2e]/40 bg-[#e11d2e]/10 px-3 py-2 text-xs text-[#f3efe6]">
                {error}
              </p>
            ) : null}
          </div>

          <form
            onSubmit={onSubmit}
            className="flex gap-2 border-t border-[#2a3038] bg-[#0d0f12] p-3"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={400}
              disabled={loading}
              placeholder="Escreve a tua dúvida…"
              className="min-w-0 flex-1 rounded-md border border-[#2a3038] bg-[#161a20] px-3 py-2 text-sm text-[#f3efe6] placeholder:text-[#9aa0a8] focus:border-[#e11d2e] focus:outline-none"
              aria-label="Mensagem"
            />
            <button
              type="submit"
              disabled={loading || input.trim().length < 2}
              className="rounded-md bg-[#e11d2e] px-3 py-2 text-sm font-medium text-[#f3efe6] transition hover:bg-[#c41626] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Enviar
            </button>
          </form>
        </section>
      ) : null}

      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
        className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#2a3038] bg-[#0d0f12] px-4 py-2.5 text-sm font-medium text-[#f3efe6] shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition hover:border-[#e11d2e] hover:bg-[#161a20]"
      >
        <ChatIcon />
        <span>Dúvidas</span>
      </button>
    </div>
  );
}

function ChatIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="text-[#e11d2e]"
    >
      <path
        d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7A2.5 2.5 0 0 1 17.5 16H10l-4.5 3.5V16H6.5A2.5 2.5 0 0 1 4 13.5v-7Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );
}
