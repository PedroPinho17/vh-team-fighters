"use client";

import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  postPublicChat,
  shouldShowPublicChatWidget,
  type PublicChatErrorKind,
  type PublicChatTurn,
} from "@/lib/public-chat";
import type { PublicLocale } from "@/lib/locale";
import type { PublicChatCopy } from "@/lib/public-ui-labels";
import { PublicChatMessage } from "./public-chat-message";
import { AssistantSources } from "./assistant-sources";

type Props = {
  enabled: boolean;
  locale?: PublicLocale;
  /** Texts in the page language, from publicChatCopy(t(locale)) on the server. */
  copy: PublicChatCopy;
};

export function PublicChatWidget({ enabled, locale = "pt", copy }: Props) {
  const pathname = usePathname();
  if (!shouldShowPublicChatWidget(enabled, pathname)) return null;
  return <PublicChatWidgetPanel locale={locale} texts={copy} />;
}

function PublicChatWidgetPanel({ locale, texts }: { locale: PublicLocale; texts: PublicChatCopy }) {
  const copy = texts.chat;
  const title = texts.title;
  const questions = texts.questions;
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<{
    question: string;
    kind: PublicChatErrorKind;
    message: string;
    retryable: boolean;
  } | null>(null);
  const [messages, setMessages] = useState<PublicChatTurn[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const started = messages.length > 0;

  useEffect(() => {
    if (!open) return;
    const el = listRef.current;
    if (!el || typeof el.scrollTo !== "function") return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [open, messages, loading]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function resetConversation() {
    setMessages([]);
    setFailure(null);
    setInput("");
    setLoading(false);
  }

  function errorText(kind: PublicChatErrorKind, serverMessage: string): string {
    if (kind === "busy") return copy.errorBusy;
    if (kind === "daily") return copy.errorDaily;
    if (kind === "unavailable") return copy.unavailable;
    if (kind === "invalid") return serverMessage;
    return copy.errorGeneric;
  }

  /** `retry` resends the question whose bubble is already the last message. */
  async function send(text: string, retry = false) {
    const message = text.trim();
    if (message.length < 2 || loading) return;

    setFailure(null);
    let historyForApi = messages;
    if (retry) {
      historyForApi = messages.slice(0, -1);
    } else {
      setInput("");
      setMessages((prev) => [...prev, { role: "user", content: message }]);
    }
    setLoading(true);

    try {
      const result = await postPublicChat({ message, history: historyForApi, locale });
      if (!result.ok) {
        setFailure({
          question: message,
          kind: result.kind,
          message: errorText(result.kind, result.message),
          retryable: result.retryable,
        });
        return;
      }
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: result.reply, ...(result.sources?.length ? { sources: result.sources } : {}) },
      ]);
    } catch {
      setFailure({ question: message, kind: "generic", message: copy.errorGeneric, retryable: true });
    } finally {
      setLoading(false);
    }
  }
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(input);
  }

  return (
    <div className="pointer-events-none fixed bottom-safe left-safe right-safe z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:left-auto sm:right-6">
      {open ? (
        <section
          id={panelId}
          role="dialog"
          aria-label={title}
          className="pointer-events-auto flex max-h-[calc(100dvh-6rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-full flex-col overflow-hidden rounded-lg border border-line bg-panel shadow-xl shadow-black/40 sm:w-[22rem]"
        >
          <header className="flex items-start justify-between gap-3 border-b border-line bg-ink px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-cream">{title}</p>
              <p className="mt-1 text-xs leading-snug text-muted">{copy.intro}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {started ? (
                <button
                  type="button"
                  onClick={resetConversation}
                  className="inline-flex min-h-11 items-center rounded-md px-2 text-xs text-muted transition hover:bg-panel-2 hover:text-cream sm:pointer-fine:min-h-9"
                >
                  {copy.newConversation}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="-mr-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-xl leading-none text-muted transition hover:bg-panel-2 hover:text-cream sm:pointer-fine:h-9 sm:pointer-fine:w-9"
                aria-label={copy.close}
              >
                {copy.closeShort}
              </button>
            </div>
          </header>

          {!started ? (
            <div className="flex flex-wrap gap-2 border-b border-line px-3 py-2">
              {questions.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => void send(q)}
                  className="min-h-11 rounded-md border border-line bg-ink px-2.5 py-1.5 text-left text-xs leading-snug text-cream transition hover:border-accent/60 disabled:opacity-50 sm:pointer-fine:min-h-9"
                >
                  {q}
                </button>
              ))}
            </div>
          ) : null}

          <div
            ref={listRef}
            className="chat-scrollbar flex min-h-[8rem] flex-1 flex-col gap-2 overflow-y-auto px-3 py-3 sm:max-h-72"
            aria-live="polite"
          >
            {messages.length === 0 && !failure ? (
              <p className="text-xs text-muted">{copy.empty}</p>
            ) : null}
            {messages.map((m, i) => (
              <div
                key={`${m.role}-${i}-${m.content.slice(0, 12)}`}
                className={
                  m.role === "user"
                    ? "ml-8 self-end rounded-lg bg-accent px-3 py-2 text-sm text-cream"
                    : "mr-6 break-words rounded-lg border border-line bg-ink px-3 py-2 text-sm leading-snug text-cream"
                }
              >
                {m.role === "assistant" ? (
                  <>
                    <PublicChatMessage text={m.content} />
                    <AssistantSources
                      sources={m.sources ?? []}
                      title={copy.sources}
                      pageShort={copy.pageShort}
                      opensNewWindow={copy.opensNewWindow}
                    />
                  </>
                ) : (
                  m.content
                )}
              </div>
            ))}
            {loading ? <p className="text-xs text-muted">{copy.writing}</p> : null}
            {failure ? (
              <div
                role="alert"
                className="rounded-lg border border-accent/40 bg-accent-soft px-3 py-2 text-xs text-cream"
              >
                <p>{failure.message}</p>
                {failure.retryable ? (
                  <button
                    type="button"
                    onClick={() => void send(failure.question, true)}
                    disabled={loading}
                    className="mt-2 inline-flex min-h-11 items-center rounded-md border border-line-strong/70 bg-ink px-3 text-xs font-semibold text-cream transition hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50 sm:pointer-fine:min-h-9"
                  >
                    {copy.retry}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <form onSubmit={onSubmit} className="flex gap-2 border-t border-line bg-ink p-3">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={400}
              disabled={loading}
              placeholder={copy.placeholder}
              className="h-11 min-w-0 flex-1 rounded-md border border-line-strong/70 bg-field px-3 text-base text-cream placeholder:text-muted outline-none transition focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/50 sm:text-sm"
              aria-label={copy.message}
            />
            <button
              type="submit"
              disabled={loading || input.trim().length < 2}
              className="h-11 shrink-0 rounded-md bg-accent px-4 text-sm font-semibold text-cream transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50"
            >
              {copy.send}
            </button>
          </form>
        </section>
      ) : null}

      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
        className="pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full border border-line bg-ink px-4 text-sm font-medium text-cream shadow-lg shadow-black/40 transition hover:border-accent hover:bg-panel"
      >
        <ChatIcon />
        <span>{copy.title}</span>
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
      className="text-accent-bright"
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
