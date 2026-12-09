"use client";

import Link from "next/link";
import { useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  STATUS_LABEL,
  STATUS_TONE,
  formatDateTimePt,
  whatsappProgress,
  type NotificationDetail,
  type NotificationRecipientRow,
  type RecipientStatus,
} from "@/lib/notifications";

const LINK_BUTTON =
  "inline-flex h-11 items-center justify-center rounded-md bg-accent px-3 text-sm font-semibold text-white hover:bg-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:pointer-fine:h-9";

/**
 * Result of a notification: the WhatsApp list (one conversation at a time, «3 de 12»),
 * the email deliveries, or the club group message. Used right after sending and from
 * the history, so the list can be resumed later.
 */
export function NotificationQueue({
  detail,
  onChange,
}: {
  detail: NotificationDetail;
  onChange: (next: NotificationDetail) => void;
}) {
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (detail.channel === "WHATSAPP_GROUP") {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted">
          {detail.whatsappGroupName ? (
            <>
              Escolhe o grupo <span className="text-cream">«{detail.whatsappGroupName}»</span> no WhatsApp.
            </>
          ) : (
            <>
              Escolhe o grupo do clube no WhatsApp. Podes guardar o nome do grupo em{" "}
              <Link href="/admin/definicoes/pagamentos" className="text-accent-bright underline hover:text-cream">
                Definições de pagamentos
              </Link>
              .
            </>
          )}
        </p>
        <pre className="whitespace-pre-wrap rounded-md border border-line bg-ink/40 p-3 font-sans text-sm text-cream/90">
          {detail.groupMessage}
        </pre>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              void navigator.clipboard?.writeText(detail.groupMessage ?? "").then(
                () => setCopied(true),
                () => setError("Não foi possível copiar. Seleciona o texto e copia à mão."),
              );
            }}
          >
            {copied ? "Mensagem copiada" : "Copiar mensagem"}
          </Button>
          {detail.groupShareLink && (
            <a href={detail.groupShareLink} target="_blank" rel="noopener noreferrer" className={LINK_BUTTON}>
              Abrir WhatsApp
            </a>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-300">
            {error}
          </p>
        )}
      </div>
    );
  }

  const whatsapp = detail.recipients.filter((r) => r.channel === "WHATSAPP");
  const email = detail.recipients.filter((r) => r.channel === "EMAIL");
  const push = detail.recipients.filter((r) => r.channel === "PUSH");
  const progress = whatsappProgress(detail.recipients);

  async function setStatus(row: NotificationRecipientRow, status: RecipientStatus) {
    setBusyId(row.id);
    setError("");
    try {
      const updated = await adminFetch<{ status: RecipientStatus; sentAt: string | null; openedAt: string | null }>(
        `/api/admin/notifications/${detail.id}/recipients/${row.id}`,
        { method: "PATCH", body: JSON.stringify({ status }) },
      );
      onChange({
        ...detail,
        recipients: detail.recipients.map((r) =>
          r.id === row.id
            ? { ...r, status: updated.status, sentAt: updated.sentAt ?? null, openedAt: updated.openedAt ?? null }
            : r,
        ),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível atualizar.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      {error && (
        <p role="alert" className="rounded-md border border-red-400/40 bg-red-500/10 p-2 text-sm text-red-300">
          {error}
        </p>
      )}
      {whatsapp.length > 0 && (
        <section aria-labelledby="wa-queue-title" className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="wa-queue-title" className="text-sm font-semibold uppercase tracking-widest text-muted">
              Lista do WhatsApp
            </h3>
            <p className="text-sm" aria-live="polite">
              <span className="font-semibold">{progress.label}</span> enviados
            </p>
          </div>
          <div
            className="h-1.5 overflow-hidden rounded bg-white/10"
            role="progressbar"
            aria-label="Progresso da lista do WhatsApp"
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={progress.done}
          >
            <div
              className="h-full bg-emerald-400/80"
              style={{ width: progress.total ? `${(progress.done / progress.total) * 100}%` : "0%" }}
            />
          </div>
          <ul className="divide-y divide-line rounded-md border border-line">
            {whatsapp.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{r.fullName}</p>
                  <p className="text-xs text-muted">{r.destination ?? r.error ?? "Sem telefone válido"}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={r.status} />
                  {r.status !== "SKIPPED" && r.whatsappLink && (
                    <a
                      href={r.whatsappLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={LINK_BUTTON}
                      aria-label={`Abrir WhatsApp de ${r.fullName}`}
                      onClick={() => {
                        if (r.status === "QUEUED") void setStatus(r, "OPENED");
                      }}
                    >
                      Abrir WhatsApp
                    </a>
                  )}
                  {(r.status === "QUEUED" || r.status === "OPENED") && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={busyId === r.id}
                      aria-label={`Marcar como enviado: ${r.fullName}`}
                      onClick={() => void setStatus(r, "MARKED_SENT")}
                    >
                      Marcar como enviado
                    </Button>
                  )}
                  {r.status === "MARKED_SENT" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busyId === r.id}
                      aria-label={`Desfazer: ${r.fullName}`}
                      onClick={() => void setStatus(r, "QUEUED")}
                    >
                      Desfazer
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {email.length > 0 && (
        <SentList
          id="email-list-title"
          title="Emails"
          rows={email}
          missing="Sem email"
          note="Os emails saem pela fila de envio; o estado atualiza ao reabrir."
        />
      )}
      {push.length > 0 && (
        <SentList
          id="push-list-title"
          title="Notificações na app"
          rows={push}
          missing="Sem dispositivo"
          note="Chegam aos dispositivos onde a conta ligou as notificações; o estado atualiza ao reabrir."
        />
      )}
    </div>
  );
}

/** Rows sent by a worker (email, app): read-only, with status and error. */
function SentList({
  id,
  title,
  rows,
  missing,
  note,
}: {
  id: string;
  title: string;
  rows: NotificationRecipientRow[];
  missing: string;
  note: string;
}) {
  return (
    <section aria-labelledby={id} className="space-y-2">
      <h3 id={id} className="text-sm font-semibold uppercase tracking-widest text-muted">
        {title}
      </h3>
      <ul className="divide-y divide-line rounded-md border border-line">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">{r.fullName}</p>
              <p className="text-xs text-muted">
                {r.destination ?? r.error ?? missing}
                {r.sentAt ? ` · ${formatDateTimePt(r.sentAt)}` : ""}
                {r.status === "FAILED" && r.error ? ` · ${r.error}` : ""}
              </p>
            </div>
            <StatusBadge status={r.status} />
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">{note}</p>
    </section>
  );
}

function StatusBadge({ status }: { status: RecipientStatus }) {
  return (
    <span className={cn("inline-flex rounded-md border px-2 py-0.5 text-xs", STATUS_TONE[status])}>
      {STATUS_LABEL[status]}
    </span>
  );
}
