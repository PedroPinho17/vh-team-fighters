"use client";

import { FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, MessageSquare, RotateCcw, X } from "lucide-react";
import {
  postPublicChat,
  shouldShowPublicChatWidget,
  type PublicChatErrorKind,
  type PublicChatTurn,
} from "@/lib/public-chat";
import {
  groupModalities,
  isTrialTopic,
  mentionedModalities,
  type ChatModality,
} from "@/lib/public-chat-rich";
import type { PublicLocale } from "@/lib/locale";
import type { PublicChatCopy } from "@/lib/public-ui-labels";
import { PublicChatMessage } from "./public-chat-message";
import { AssistantSources } from "./assistant-sources";

type Props = {
  enabled: boolean;
  locale?: PublicLocale;
  /** Texts in the page language, from publicChatCopy(t(locale)) on the server. */
  copy: PublicChatCopy;
  /** Club logo for the avatar; null = the club's initials. */
  logoUrl?: string | null;
  /** Published modalities, to show the ones a reply names as links grouped by category. */
  modalities?: readonly ChatModality[];
  /** Category keys in display order (MODALITY_CATEGORIES). */
  modalityCategories?: readonly string[];
  /** wa.me link of the club; null = the footnote without the link. */
  whatsappHref?: string | null;
};

const MESSAGE_MAX = 400;
/** «Marcar aula grátis» goes where the rest of the site sends it (the home CTA band). */
export const CHAT_TRIAL_HREF = "/contactos";

export function PublicChatWidget({ enabled, ...rest }: Props) {
  const pathname = usePathname();
  if (!shouldShowPublicChatWidget(enabled, pathname)) return null;
  return <PublicChatWidgetPanel {...rest} />;
}

function Avatar({ logoUrl, size }: { logoUrl?: string | null; size: "lg" | "sm" }) {
  const box = size === "lg" ? "h-10 w-10 border-2 border-accent" : "h-7 w-7 border border-line-strong";
  return (
    <span aria-hidden className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink ${box}`}>
      {logoUrl ? (
        // Club logo from branding (any host/format): a plain <img> keeps it simple and small.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" className="h-full w-full object-contain p-0.5" />
      ) : (
        <span className="text-[10px] font-bold text-accent-bright">VH</span>
      )}
    </span>
  );
}

function TypingDots({ label }: { label: string }) {
  return (
    <span role="status" aria-label={label} className="inline-flex items-center gap-1 px-1 py-2" data-testid="chat-typing">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          aria-hidden
          className="h-2 w-2 animate-bounce rounded-full bg-muted motion-reduce:animate-none"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}

function PublicChatWidgetPanel({
  locale = "pt",
  copy: texts,
  logoUrl,
  modalities = [],
  modalityCategories = [],
  whatsappHref,
}: Omit<Props, "enabled">) {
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
  const launcherRef = useRef<HTMLButtonElement>(null);
  const started = messages.length > 0;
  const canSend = input.trim().length >= 2 && !loading;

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

  function close() {
    setOpen(false);
    // Back to the button that opened the panel.
    requestAnimationFrame(() => launcherRef.current?.focus());
  }

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function resetConversation() {
    setMessages([]);
    setFailure(null);
    setInput("");
    setLoading(false);
    inputRef.current?.focus();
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
    <>
      {open ? (
        <section
          id={panelId}
          role="dialog"
          aria-label={title}
          className="fixed inset-0 z-[70] flex flex-col overflow-hidden bg-panel pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] sm:inset-auto sm:bottom-6 sm:right-6 sm:h-[min(620px,calc(100dvh-3rem))] sm:w-[380px] sm:rounded-2xl sm:border sm:border-line-strong sm:p-0 sm:shadow-[0_24px_64px_rgba(0,0,0,0.6)]"
        >
          <header className="flex items-center gap-3 border-b border-line px-4 py-3">
            <Avatar logoUrl={logoUrl} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-cream">{title}</p>
              <p className="flex items-center gap-1.5 text-xs leading-snug text-muted">
                <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                <span className="truncate">{copy.status}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={resetConversation}
              disabled={!started && !failure}
              aria-label={copy.newConversation}
              title={copy.newConversation}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted transition hover:bg-panel-2 hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40"
            >
              <RotateCcw className="h-[18px] w-[18px]" aria-hidden />
            </button>
            <button
              type="button"
              onClick={close}
              aria-label={copy.close}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted transition hover:bg-panel-2 hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </header>

          <div
            ref={listRef}
            className="chat-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
            aria-live="polite"
            data-testid="chat-messages"
          >
            <AssistantBubble logoUrl={logoUrl}>
              <PublicChatMessage text={copy.welcome} />
            </AssistantBubble>

            {!started ? (
              <div className="pl-9">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-muted">{copy.quickTitle}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {questions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={loading}
                      onClick={() => void send(q)}
                      className="inline-flex h-10 items-center rounded-full border border-line-strong px-4 text-sm text-cream transition hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {messages.map((m, i) =>
              m.role === "user" ? (
                <div
                  key={`u-${i}`}
                  className="ml-10 self-end break-words rounded-[14px_14px_4px_14px] bg-accent px-3.5 py-2 text-sm text-white"
                >
                  {m.content}
                </div>
              ) : (
                <AssistantReply
                  key={`a-${i}`}
                  reply={m}
                  question={messages[i - 1]?.role === "user" ? messages[i - 1].content : ""}
                  logoUrl={logoUrl}
                  modalities={modalities}
                  modalityCategories={modalityCategories}
                  copy={copy}
                />
              ),
            )}
            {loading ? (
              <AssistantBubble logoUrl={logoUrl}>
                <TypingDots label={copy.writing} />
              </AssistantBubble>
            ) : null}
            {failure ? (
              <div role="alert" className="rounded-lg border border-accent/40 bg-accent-soft px-3 py-2 text-xs text-cream">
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

          <div className="border-t border-line px-4 pb-3 pt-3">
            <form onSubmit={onSubmit} className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={MESSAGE_MAX}
                disabled={loading}
                placeholder={copy.placeholder}
                className="h-[46px] min-w-0 flex-1 rounded-full border border-line-strong bg-ink px-4 text-base text-cream outline-none transition placeholder:text-muted focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/50 sm:text-sm"
                aria-label={copy.message}
              />
              <button
                type="submit"
                disabled={!canSend}
                aria-label={copy.send}
                className={`inline-flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-panel disabled:cursor-not-allowed ${
                  canSend ? "bg-accent text-white hover:bg-accent-strong" : "bg-line-strong text-muted"
                }`}
              >
                <ArrowRight className="h-5 w-5" aria-hidden />
              </button>
            </form>
            <p className="mt-2 text-center text-xs leading-snug text-muted">
              {copy.footnote}{" "}
              {whatsappHref ? (
                <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-cream">
                  {copy.footnoteLink}
                </a>
              ) : (
                copy.footnoteLink
              )}
              .
            </p>
          </div>
        </section>
      ) : null}

      {!open ? (
        <button
          ref={launcherRef}
          type="button"
          aria-expanded={false}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          // Phones (< sm): a 56px red round button with only the icon, so it covers less of the
          // page; the text stays as its accessible name. From sm: the pill with the text, as before.
          className="fixed bottom-[calc(max(1rem,env(safe-area-inset-bottom))+var(--mobile-action-bar,0px))] right-[max(1rem,env(safe-area-inset-right))] z-40 inline-flex h-14 w-14 items-center justify-center gap-0 rounded-full border border-accent bg-accent p-0 text-sm font-semibold text-cream shadow-[0_12px_32px_rgba(0,0,0,0.5)] transition hover:border-accent-strong hover:bg-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream focus-visible:ring-offset-2 focus-visible:ring-offset-ink sm:bottom-6 sm:right-6 sm:w-auto sm:justify-start sm:gap-3 sm:border-line-strong sm:bg-panel sm:py-1.5 sm:pl-1.5 sm:pr-5 sm:hover:border-accent sm:hover:bg-panel sm:focus-visible:ring-accent sm:focus-visible:ring-offset-0"
        >
          <span
            aria-hidden
            className="inline-flex items-center justify-center rounded-full text-white sm:h-11 sm:w-11 sm:bg-accent"
          >
            <MessageSquare className="h-6 w-6 sm:h-5 sm:w-5" />
          </span>
          <span className="sr-only sm:not-sr-only">{copy.launcher}</span>
        </button>
      ) : null}
    </>
  );
}

function AssistantBubble({ logoUrl, children }: { logoUrl?: string | null; children: React.ReactNode }) {
  return (
    <div className="mr-4 flex items-end gap-2">
      <Avatar logoUrl={logoUrl} size="sm" />
      <div className="min-w-0 flex-1 rounded-[14px_14px_14px_4px] border border-line border-l-2 border-l-accent bg-panel-2 px-3.5 py-2.5 text-sm leading-relaxed text-cream">
        {children}
      </div>
    </div>
  );
}

function AssistantReply({
  reply,
  question,
  logoUrl,
  modalities,
  modalityCategories,
  copy,
}: {
  reply: PublicChatTurn;
  question: string;
  logoUrl?: string | null;
  modalities: readonly ChatModality[];
  modalityCategories: readonly string[];
  copy: PublicChatCopy["chat"];
}) {
  const named = useMemo(() => mentionedModalities(reply.content, modalities), [reply.content, modalities]);
  const groups = useMemo(
    () => groupModalities(named, modalityCategories, copy.modalityCategories, copy.otherModalities),
    [named, modalityCategories, copy.modalityCategories, copy.otherModalities],
  );
  const showActions = named.length > 0 || isTrialTopic(question, reply.content);
  return (
    <AssistantBubble logoUrl={logoUrl}>
      {groups.length ? (
        <div className="mb-3 space-y-3" data-testid="chat-modalities">
          {groups.map((group) => (
            <div key={group.key || "other"}>
              {groups.length > 1 || group.key ? <p className="mb-1.5 font-semibold text-cream">{group.label}</p> : null}
              <ul className="flex flex-wrap gap-1.5">
                {group.items.map((m) => (
                  <li key={m.slug}>
                    <Link
                      href={`/modalidades/${encodeURIComponent(m.slug)}`}
                      className="inline-flex h-9 items-center rounded-full border border-line-strong bg-ink px-3 text-sm text-cream transition hover:border-accent"
                    >
                      {m.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
      <PublicChatMessage text={reply.content} pillModalities={named} />
      <AssistantSources
        sources={reply.sources ?? []}
        title={copy.sources}
        pageShort={copy.pageShort}
        opensNewWindow={copy.opensNewWindow}
      />
      {showActions ? (
        <div className="mt-3 flex flex-wrap gap-2" data-testid="chat-actions">
          <Link
            href="/horarios"
            className="inline-flex h-10 items-center rounded-md border border-line-strong px-3.5 text-sm font-semibold text-cream transition hover:bg-white/5"
          >
            {copy.seeSchedule}
          </Link>
          <Link
            href={CHAT_TRIAL_HREF}
            className="inline-flex h-10 items-center rounded-md bg-accent px-3.5 text-sm font-semibold text-white transition hover:bg-accent-strong"
          >
            {copy.bookTrial}
          </Link>
        </div>
      ) : null}
    </AssistantBubble>
  );
}
