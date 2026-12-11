"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { NOTIFICATION_VARIABLES, notificationTemplate, plural } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { NotificationQueue } from "@/components/admin/notification-queue";
import { SelectAllNone } from "@/components/admin/select-all-none";
import { allOptionIds, allOptionsSelected } from "@/lib/bulk-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import {
  AUDIENCE_OPTIONS,
  CHANNEL_OPTIONS,
  STEPS,
  archivedRemovedNotice,
  audienceError,
  audienceSummary,
  channelUnavailableReason,
  defaultTemplateKey,
  firstAvailableChannel,
  insertAtCaret,
  isGroup,
  messageErrors,
  nextStep,
  previousStep,
  templatesFor,
  usesEmail,
  usesWhatsapp,
  visibleSteps,
  whatsappCountLabel,
  type AudienceInput,
  type NotificationChannel,
  type NotificationChargeContext,
  type NotificationDetail,
  type NotificationPreview,
  type PersonRef,
  type RecipientContacts,
  type Step,
} from "@/lib/notifications";

type ModalityOption = { id: string; name: string };

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

export type SendNotificationModalProps = {
  onClose: () => void;
  /** Module «Lembretes por email» is on (the email channel needs it). */
  emailAvailable: boolean;
  /** Athletes picked before opening (athlete detail): starts on «Atleta específico». */
  preselected?: PersonRef[];
  /** Period of the payment audiences (defaults to none = every open charge). */
  defaultPeriod?: string;
  /** Called once the notification is saved (to refresh the history). */
  onCreated?: (detail: NotificationDetail) => void;
  /** Template picked on open (e.g. «Lembrete de pagamento» from a payments row). */
  initialTemplateKey?: string;
  /** Contacts of the one preselected athlete: a channel they cannot get is disabled. */
  contacts?: RecipientContacts;
  /** Charge the send is about (payments row): shown on top; the group channel is hidden. */
  charge?: NotificationChargeContext;
};

/**
 * «Enviar notificação»: Canal → Destinatários → Mensagem → Resumo. Nothing is sent before
 * the last step; after it, the email goes through the queue and the WhatsApp list opens
 * right here (and stays in the history to resume later).
 */
export function SendNotificationModal({
  onClose,
  emailAvailable,
  preselected,
  defaultPeriod = "",
  onCreated,
  initialTemplateKey,
  contacts,
  charge,
}: SendNotificationModalProps) {
  const [step, setStep] = useState<Step>(0);
  const [channel, setChannel] = useState<NotificationChannel>(
    () => firstAvailableChannel({ emailAvailable, contacts }) ?? (emailAvailable ? "EMAIL" : "WHATSAPP"),
  );
  const [audience, setAudience] = useState<AudienceInput>(
    preselected?.length
      ? { type: "MEMBERS", memberIds: preselected.map((p) => p.id) }
      : { type: "UNPAID", period: defaultPeriod },
  );
  const [picked, setPicked] = useState<PersonRef[]>(preselected ?? []);
  const [templateKey, setTemplateKey] = useState(
    () =>
      initialTemplateKey ??
      defaultTemplateKey(emailAvailable ? "EMAIL" : "WHATSAPP", preselected?.length ? "MEMBERS" : "UNPAID"),
  );
  const [subject, setSubject] = useState(() => notificationTemplate(templateKey)?.subject ?? "");
  const [body, setBody] = useState(() => notificationTemplate(templateKey)?.body ?? "");
  const [touchedMessage, setTouchedMessage] = useState(false);
  const [pushToo, setPushToo] = useState(false);
  const [preview, setPreview] = useState<NotificationPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<NotificationDetail | null>(null);
  const [modalities, setModalities] = useState<ModalityOption[]>([]);
  /** Archived (LEFT) athletes removed from prefilled / selected recipients (sticky notice). */
  const [archivedRemovedCount, setArchivedRemovedCount] = useState(0);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const group = isGroup(channel);
  const audienceProblem = group ? null : audienceError(audience);
  const msgErrors = messageErrors({ channel, subject, body });
  const msgOk = !msgErrors.subject && !msgErrors.body && !(preview?.unknownVariables.length ?? 0);

  // Modalities for the «Por modalidade» audience.
  useEffect(() => {
    adminFetch<ModalityOption[]>("/api/admin/modalities")
      .then((rows) => setModalities(rows.map((m) => ({ id: m.id, name: m.name }))))
      .catch(() => setModalities([]));
  }, []);

  // Live counts and sample: debounced, from the recipients step on. Sends nothing.
  const previewKey = JSON.stringify({ channel, audience, templateKey, subject, body, pushToo, step: step > 0 });
  useEffect(() => {
    if (step === 0 || created) return;
    if (!group && audienceProblem) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    setPreviewLoading(true);
    const handle = setTimeout(() => {
      adminFetch<NotificationPreview>("/api/admin/notifications/preview", {
        method: "POST",
        body: JSON.stringify({
          channel,
          audience: group ? { type: "WHATSAPP_GROUP" } : cleanAudience(audience),
          templateKey,
          subject: usesEmail(channel) ? subject : undefined,
          body,
          push: pushOn || undefined,
        }),
      })
        .then((data) => {
          if (!cancelled) {
            setPreview(data);
            setError("");
            const removed = data.excludedArchivedCount ?? 0;
            if (removed > 0 && !group && audience.type === "MEMBERS") {
              setArchivedRemovedCount(removed);
              const keep = new Set(data.recipients.map((r) => r.id));
              setPicked((prev) => {
                const next = prev.filter((p) => keep.has(p.id));
                if (next.length === prev.length) return prev;
                setAudience((a) => ({ ...a, memberIds: next.map((p) => p.id) }));
                return next;
              });
            }
          }
        })
        .catch((err) => {
          if (!cancelled) setError(err instanceof Error ? err.message : "Não foi possível calcular os destinatários.");
        })
        .finally(() => {
          if (!cancelled) setPreviewLoading(false);
        });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
    // previewKey sums up every input of the preview.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey, created]);

  function chooseChannel(next: NotificationChannel) {
    setChannel(next);
    // The group only takes «Aviso geral»: switch away from payment templates.
    if (isGroup(next) && notificationTemplate(templateKey)?.payment) applyTemplate("general");
  }

  function applyTemplate(key: string) {
    const t = notificationTemplate(key);
    setTemplateKey(key);
    if (!t) return;
    setSubject(t.subject);
    setBody(t.body);
    setTouchedMessage(false);
  }

  function chooseAudience(type: AudienceInput["type"]) {
    setAudience((prev) => ({ ...prev, type }));
    // Fresh template only while the admin has not written their own text.
    if (!touchedMessage) applyTemplate(defaultTemplateKey(channel, type));
  }

  function insertVariable(key: string) {
    const el = bodyRef.current;
    const next = insertAtCaret(body, `{${key}}`, el?.selectionStart, el?.selectionEnd);
    setBody(next.text);
    setTouchedMessage(true);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(next.caret, next.caret);
    });
  }

  function canGoOn(): boolean {
    if (step === 0) return group || channelUnavailableReason(channel, { emailAvailable, contacts }) === null;
    if (step === 1) return !audienceProblem && !previewLoading && (preview?.counts.total ?? 0) > 0;
    if (step === 2) return msgOk;
    return true;
  }

  // «Notificação na app» only exists when the server has push and someone has a device.
  const pushOffer = !group && Boolean(preview?.pushAvailable) && (preview?.pushReachable ?? 0) > 0;
  const pushOn = !group && pushToo;

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const detail = await adminFetch<NotificationDetail>("/api/admin/notifications", {
        method: "POST",
        body: JSON.stringify({
          channel,
          audience: group ? { type: "WHATSAPP_GROUP" } : cleanAudience(audience),
          templateKey,
          subject: usesEmail(channel) ? subject.trim() : undefined,
          body: body.trim(),
          push: pushOn || undefined,
        }),
      });
      setCreated(detail);
      onCreated?.(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível enviar a notificação.");
    } finally {
      setBusy(false);
    }
  }

  const modalityNames = useMemo(
    () => modalities.filter((m) => audience.modalityIds?.includes(m.id)).map((m) => m.name),
    [modalities, audience.modalityIds],
  );

  if (created) {
    return (
      <AdminModal
        title={group ? "Mensagem para o grupo" : "Notificação criada"}
        description={createdDescription(created)}
        onClose={onClose}
        size="xl"
      >
        <NotificationQueue detail={created} onChange={setCreated} />
        <ModalActions>
          <Button type="button" onClick={onClose}>
            Fechar
          </Button>
        </ModalActions>
      </AdminModal>
    );
  }

  const steps = visibleSteps(channel);
  // One athlete about one charge: the club group never carries per-athlete data.
  const channelOptions = charge ? CHANNEL_OPTIONS.filter((o) => !isGroup(o.value)) : CHANNEL_OPTIONS;

  return (
    <AdminModal
      title="Enviar notificação"
      description="Nada é enviado antes do último passo."
      error={error}
      onClose={onClose}
      size="xl"
      chrome={
        <>
          {charge && <ChargeContext charge={charge} name={preselected?.[0]?.fullName} />}
          <ol className="mb-1 flex flex-wrap gap-2 text-xs" aria-label="Passos">
            {steps.map((s, i) => (
              <li
                key={s}
                aria-current={s === step ? "step" : undefined}
                className={cn(
                  "rounded-md border px-2.5 py-1",
                  s === step ? "border-accent bg-accent/15 text-cream" : "border-line text-muted",
                )}
              >
                {i + 1}. {STEPS[s]}
              </li>
            ))}
          </ol>
        </>
      }
    >
      {step === 0 && (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm text-cream/80">Por onde queres avisar?</legend>
          {channelOptions.map((opt) => {
            const reason = isGroup(opt.value) ? null : channelUnavailableReason(opt.value, { emailAvailable, contacts });
            const moduleOff = usesEmail(opt.value) && !emailAvailable;
            const disabled = reason !== null;
            return (
              <label
                key={opt.value}
                className={cn(
                  "flex gap-3 rounded-md border p-3",
                  channel === opt.value ? "border-accent bg-accent/10" : "border-line",
                  disabled ? "opacity-60" : "cursor-pointer hover:bg-white/5",
                )}
              >
                <input
                  type="radio"
                  name="notification-channel"
                  className="mt-1 h-4 w-4"
                  value={opt.value}
                  aria-label={opt.label}
                  aria-describedby={`notification-channel-${opt.value}-hint${disabled ? ` notification-channel-${opt.value}-reason` : ""}`}
                  checked={channel === opt.value}
                  disabled={disabled}
                  onChange={() => chooseChannel(opt.value)}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{opt.label}</span>
                  <span id={`notification-channel-${opt.value}-hint`} className="block text-xs text-muted">
                    {opt.hint}
                  </span>
                  {disabled && (
                    <span id={`notification-channel-${opt.value}-reason`} className="mt-1 block text-xs text-amber-200">
                      {reason}
                      {moduleOff && (
                        <>
                          {" "}
                          <Link href="/admin/modulos" className="underline hover:text-cream">
                            Abrir Módulos
                          </Link>
                        </>
                      )}
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </fieldset>
      )}

      {step === 1 && !group && (
        <div className="space-y-4">
          <div className="space-y-1">
            <FieldLabel htmlFor="notification-audience">Quem recebe</FieldLabel>
            <select
              id="notification-audience"
              className={SELECT_CLASS}
              value={audience.type}
              onChange={(e) => chooseAudience(e.target.value as AudienceInput["type"])}
            >
              {AUDIENCE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          {(audience.type === "UNPAID" || audience.type === "OVERDUE") && (
            <div className="space-y-1">
              <FieldLabel htmlFor="notification-period">Período (opcional)</FieldLabel>
              <Input
                id="notification-period"
                value={audience.period ?? ""}
                placeholder="AAAA-MM ou AAAA; vazio = todos"
                onChange={(e) => setAudience((a) => ({ ...a, period: e.target.value }))}
              />
            </div>
          )}

          {audience.type === "MEMBERS" && (
            <MemberPicker
              picked={picked}
              onChange={(next) => {
                setPicked(next);
                setAudience((a) => ({ ...a, memberIds: next.map((p) => p.id) }));
              }}
            />
          )}

          {archivedRemovedCount > 0 && (
            <p className="text-sm text-muted" role="status">
              {archivedRemovedNotice(archivedRemovedCount)}
            </p>
          )}

          {audience.type === "MODALITIES" && (
            <fieldset className="space-y-1">
              <legend className="mb-1 text-sm">Modalidades</legend>
              {modalities.length === 0 ? (
                <p className="text-sm text-muted">Sem modalidades.</p>
              ) : (
                <>
                <SelectAllNone
                  noun="modalidades"
                  allSelected={allOptionsSelected(modalities, audience.modalityIds ?? [])}
                  noneSelected={(audience.modalityIds ?? []).length === 0}
                  onSelectAll={() =>
                    setAudience((a) => ({ ...a, modalityIds: allOptionIds(modalities) }))
                  }
                  onSelectNone={() => setAudience((a) => ({ ...a, modalityIds: [] }))}
                />
                <div className="grid gap-1 sm:grid-cols-2">
                  {modalities.map((m) => (
                    <label key={m.id} className="flex min-h-11 items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="h-4 w-4"
                        checked={audience.modalityIds?.includes(m.id) ?? false}
                        onChange={(e) =>
                          setAudience((a) => ({
                            ...a,
                            modalityIds: e.target.checked
                              ? [...(a.modalityIds ?? []), m.id]
                              : (a.modalityIds ?? []).filter((id) => id !== m.id),
                          }))
                        }
                      />
                      {m.name}
                    </label>
                  ))}
                </div>
                </>
              )}
            </fieldset>
          )}

          {audienceProblem ? (
            <p className="text-sm text-muted">{audienceProblem}</p>
          ) : (
            <AudienceCounts preview={preview} loading={previewLoading} channel={channel} />
          )}
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
          <div className="space-y-4">
            <div className="space-y-1">
              <FieldLabel htmlFor="notification-template">Modelo</FieldLabel>
              <select
                id="notification-template"
                className={SELECT_CLASS}
                value={templateKey}
                onChange={(e) => applyTemplate(e.target.value)}
              >
                {templatesFor(channel).map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            {usesEmail(channel) && (
              <div className="space-y-1">
                <FieldLabel htmlFor="notification-subject" required>
                  Assunto do email
                </FieldLabel>
                <Input
                  id="notification-subject"
                  value={subject}
                  maxLength={200}
                  aria-invalid={Boolean(msgErrors.subject)}
                  aria-describedby={msgErrors.subject ? "notification-subject-error" : undefined}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    setTouchedMessage(true);
                  }}
                />
                <FieldError id="notification-subject-error">{msgErrors.subject}</FieldError>
              </div>
            )}
            <div className="space-y-1">
              <FieldLabel htmlFor="notification-body" required>
                Mensagem
              </FieldLabel>
              <div className="flex flex-wrap gap-1" aria-label="Inserir variável">
                {NOTIFICATION_VARIABLES.filter((v) => !group || v.key === "clube").map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    title={v.label}
                    className="min-h-9 rounded border border-line-strong px-2 font-mono text-xs text-cream/85 hover:bg-white/5"
                    onClick={() => insertVariable(v.key)}
                  >
                    {`{${v.key}}`}
                  </button>
                ))}
              </div>
              <Textarea
                id="notification-body"
                ref={bodyRef}
                rows={9}
                value={body}
                maxLength={4000}
                aria-invalid={Boolean(msgErrors.body)}
                aria-describedby="notification-body-count notification-body-error"
                onChange={(e) => {
                  setBody(e.target.value);
                  setTouchedMessage(true);
                }}
              />
              <p id="notification-body-count" className="text-xs text-muted">
                {usesWhatsapp(channel) || group ? whatsappCountLabel(body.length) : plural(body.length, "carácter", "caracteres")}
              </p>
              <FieldError id="notification-body-error">{msgErrors.body}</FieldError>
              {!!preview?.unknownVariables.length && (
                <p className="text-sm text-red-300" role="alert">
                  Variáveis desconhecidas: {preview.unknownVariables.map((v) => `{${v}}`).join(", ")}.
                </p>
              )}
              {group && (
                <p className="text-xs text-muted">
                  O grupo vê a mesma mensagem: só avisos gerais, sem nomes nem valores de cada atleta.
                </p>
              )}
            </div>
          </div>
          <MessageSample preview={preview} loading={previewLoading} channel={channel} />
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_minmax(0,1fr)]">
            <dt className="text-muted">Canal</dt>
            <dd>{CHANNEL_OPTIONS.find((o) => o.value === channel)?.label}</dd>
            <dt className="text-muted">Destinatários</dt>
            <dd>{group ? "Grupo do WhatsApp do clube" : audienceSummary(audience, { members: picked, modalities: modalityNames })}</dd>
            <dt className="text-muted">Modelo</dt>
            <dd>{notificationTemplate(templateKey)?.label ?? templateKey}</dd>
            {usesEmail(channel) && (
              <>
                <dt className="text-muted">Assunto</dt>
                <dd>{subject}</dd>
              </>
            )}
          </dl>
          {(pushOffer || pushToo) && (
            <PushOption
              checked={pushToo}
              reachable={preview?.pushReachable ?? 0}
              onChange={setPushToo}
            />
          )}
          {!group && <AudienceCounts preview={preview} loading={previewLoading} channel={channel} />}
          {!!preview?.duplicates.length && (
            <div className="rounded-md border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-100" role="status">
              <p className="font-semibold">
                {preview.duplicates.length === 1
                  ? "1 pessoa já recebeu um aviso de pagamento deste período nas últimas 24 horas."
                  : `${preview.duplicates.length} pessoas já receberam um aviso de pagamento deste período nas últimas 24 horas.`}
              </p>
              <p className="mt-1 text-amber-100/80">
                {preview.duplicates.map((d) => d.fullName).join(", ")}. Podes enviar na mesma.
              </p>
            </div>
          )}
          <MessageSample preview={preview} loading={previewLoading} channel={channel} />
          {usesWhatsapp(channel) && (
            <p className="text-xs text-muted">
              O WhatsApp não é enviado automaticamente: a seguir abre-se a lista para abrires cada conversa.
            </p>
          )}
        </div>
      )}

      <ModalActions>
        {step > 0 && (
          <Button type="button" variant="secondary" disabled={busy} onClick={() => setStep(previousStep(step, channel))}>
            Voltar
          </Button>
        )}
        {step < 3 ? (
          <Button type="button" disabled={!canGoOn()} onClick={() => setStep(nextStep(step, channel))}>
            Seguinte
          </Button>
        ) : (
          <Button type="button" disabled={busy || previewLoading || !msgOk} onClick={() => void submit()}>
            {busy ? "A guardar..." : confirmLabel(channel, preview)}
          </Button>
        )}
      </ModalActions>
    </AdminModal>
  );
}

/** The charge a payments-row send is about: what, how much is left and whether it is late. */
function ChargeContext({ charge, name }: { charge: NotificationChargeContext; name?: string }) {
  return (
    <section
      aria-label="Cobrança"
      data-charge-context
      className={cn(
        "mb-3 rounded-md border p-2.5 text-sm @[700px]:p-3",
        charge.isOverdue ? "border-red-400/40 bg-red-500/10" : "border-line bg-ink/40",
      )}
    >
      <p className="text-xs uppercase tracking-widest text-muted">
        Cobrança{name ? ` de ${name}` : ""}
      </p>
      {/* Compact single line on short viewports (@media height); grid from ~700px height. */}
      <p className="mt-1.5 text-sm text-cream max-[699px]:block min-[700px]:hidden">
        <span className="font-semibold">{charge.kindLabel}</span>
        {" · "}
        {charge.periodLabel}
        {" · "}
        <span className="font-semibold">{charge.remainingLabel}</span>
        {" · "}
        {charge.dueLabel}
        {" · "}
        <span className={cn(charge.isOverdue && "font-semibold text-red-200")}>{charge.statusLabel}</span>
      </p>
      <dl className="mt-2 hidden grid-cols-2 gap-x-4 gap-y-2 min-[700px]:grid sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted">{charge.kindLabel}</dt>
          <dd className="font-semibold">{charge.periodLabel}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Em falta</dt>
          <dd className="font-semibold">{charge.remainingLabel}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Vencimento</dt>
          <dd>{charge.dueLabel}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Estado</dt>
          <dd className={cn(charge.isOverdue && "font-semibold text-red-200")}>{charge.statusLabel}</dd>
        </div>
      </dl>
    </section>
  );
}

function cleanAudience(a: AudienceInput): AudienceInput {
  const out: AudienceInput = { type: a.type };
  if (a.type === "MEMBERS") out.memberIds = a.memberIds ?? [];
  if (a.type === "MODALITIES") out.modalityIds = a.modalityIds ?? [];
  if ((a.type === "UNPAID" || a.type === "OVERDUE") && a.period?.trim()) out.period = a.period.trim();
  return out;
}

export function confirmLabel(channel: NotificationChannel, preview: NotificationPreview | null): string {
  if (isGroup(channel)) return "Guardar e abrir mensagem";
  const email = preview?.counts.email ?? 0;
  const wa = preview?.counts.whatsapp ?? 0;
  const app = preview?.counts.push ?? 0;
  const extra = app > 0 ? ` + ${app} na app` : "";
  if (channel === "EMAIL") return `Enviar ${plural(email, "email", "emails")}${extra}`;
  if (channel === "WHATSAPP") return `Criar lista do WhatsApp (${wa})${extra}`;
  return `Enviar ${plural(email, "email", "emails")} e criar lista do WhatsApp (${wa})${extra}`;
}

/** Extra channel, never a replacement: only people whose contact email has a device. */
function PushOption({
  checked,
  reachable,
  onChange,
}: {
  checked: boolean;
  reachable: number;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="rounded-md border border-line p-3">
      <label className="flex cursor-pointer items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-[var(--accent)]"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-describedby="notification-push-hint"
        />
        <span>
          <span className="font-medium">Notificação na app</span>
          <span id="notification-push-hint" className="mt-0.5 block text-xs text-muted">
            {reachable === 1
              ? "Também como notificação no dispositivo para 1 pessoa que tem as notificações da app ligadas."
              : `Também como notificação no dispositivo para ${reachable} pessoas que têm as notificações da app ligadas.`}{" "}
            Não substitui o email nem o WhatsApp.
          </span>
        </span>
      </label>
    </div>
  );
}

function createdDescription(d: NotificationDetail): string {
  if (d.channel === "WHATSAPP_GROUP") return "Copia a mensagem ou abre o WhatsApp e escolhe o grupo.";
  const parts: string[] = [];
  if (d.emailCount) parts.push(`${plural(d.emailCount, "email", "emails")} na fila de envio`);
  if (d.whatsappCount) parts.push(`${d.whatsappCount} na lista do WhatsApp`);
  const app = d.recipients?.filter((r) => r.channel === "PUSH").length ?? 0;
  if (app) parts.push(`${app} na app`);
  return parts.length ? `${parts.join(", ")}.` : "Ninguém tinha contacto para este canal.";
}

function AudienceCounts({
  preview,
  loading,
  channel,
}: {
  preview: NotificationPreview | null;
  loading: boolean;
  channel: NotificationChannel;
}) {
  if (!preview) {
    return <p className="text-sm text-muted">{loading ? "A contar destinatários..." : ""}</p>;
  }
  const c = preview.counts;
  const skipped = [
    ...(usesEmail(channel) ? c.skippedNoEmail.map((p) => ({ ...p, why: "sem email" })) : []),
    ...(usesWhatsapp(channel) ? c.skippedNoPhone.map((p) => ({ ...p, why: "sem telefone" })) : []),
  ];
  return (
    <div className="space-y-2" aria-live="polite" aria-busy={loading}>
      <ul className="grid gap-2 sm:grid-cols-3">
        <li className="rounded-md border border-line p-3">
          <p className="text-xs uppercase tracking-widest text-muted">Pessoas</p>
          <p className="mt-1 font-display text-2xl">{c.total}</p>
        </li>
        {usesEmail(channel) && (
          <li className="rounded-md border border-line p-3">
            <p className="text-xs uppercase tracking-widest text-muted">Email</p>
            <p className="mt-1 font-display text-2xl">{c.email}</p>
          </li>
        )}
        {usesWhatsapp(channel) && (
          <li className="rounded-md border border-line p-3">
            <p className="text-xs uppercase tracking-widest text-muted">WhatsApp</p>
            <p className="mt-1 font-display text-2xl">{c.whatsapp}</p>
          </li>
        )}
        {(c.push ?? 0) > 0 && (
          <li className="rounded-md border border-line p-3">
            <p className="text-xs uppercase tracking-widest text-muted">App</p>
            <p className="mt-1 font-display text-2xl">{c.push}</p>
          </li>
        )}
      </ul>
      {c.total === 0 && <p className="text-sm text-muted">Ninguém corresponde a este público.</p>}
      {skipped.length > 0 && (
        <details className="rounded-md border border-line p-3 text-sm">
          <summary className="cursor-pointer text-cream/85">
            {skipped.length === 1 ? "1 contacto em falta" : `${skipped.length} contactos em falta`} (ficam de fora)
          </summary>
          <ul className="mt-2 space-y-1 text-muted">
            {skipped.map((p) => (
              <li key={`${p.id}-${p.why}`}>
                {p.fullName} <span className="text-xs">({p.why})</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function MessageSample({
  preview,
  loading,
  channel,
}: {
  preview: NotificationPreview | null;
  loading: boolean;
  channel: NotificationChannel;
}) {
  const sample = preview?.sample;
  return (
    <section aria-label="Pré-visualização" className="rounded-md border border-line bg-ink/40 p-3">
      <p className="text-xs uppercase tracking-widest text-muted">
        {isGroup(channel)
          ? "Como fica no grupo"
          : sample?.fullName
            ? `Como fica para ${sample.fullName}`
            : "Pré-visualização"}
      </p>
      {sample ? (
        <>
          {sample.subject && <p className="mt-2 text-sm font-semibold">{sample.subject}</p>}
          <p className="mt-2 whitespace-pre-wrap text-sm text-cream/90">{sample.body}</p>
        </>
      ) : (
        <p className="mt-2 text-sm text-muted">{loading ? "A preparar..." : "Escreve a mensagem para a ver aqui."}</p>
      )}
    </section>
  );
}

/** Multi-select of active athletes with a debounced server search (never LEFT / PAUSED). */
function MemberPicker({ picked, onChange }: { picked: PersonRef[]; onChange: (next: PersonRef[]) => void }) {
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<PersonRef[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const handle = setTimeout(() => {
      const qs = new URLSearchParams({ limit: "20", status: "ACTIVE" });
      if (search.trim()) qs.set("search", search.trim());
      setLoading(true);
      adminFetch<{ items: PersonRef[] }>(`/api/admin/members?${qs}`)
        .then((data) => {
          if (!cancelled) setResults((data.items ?? []).map((m) => ({ id: m.id, fullName: m.fullName })));
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [search]);

  const pickedIds = new Set(picked.map((p) => p.id));
  return (
    <div className="space-y-2">
      {picked.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Escolhidos">
          {picked.map((p) => (
            <li key={p.id} className="inline-flex items-center gap-1 rounded-md border border-line-strong py-1 pl-2 pr-1 text-sm">
              {p.fullName}
              <button
                type="button"
                aria-label={`Retirar ${p.fullName}`}
                className="inline-flex h-7 w-7 items-center justify-center rounded text-muted hover:bg-white/5 hover:text-cream"
                onClick={() => onChange(picked.filter((x) => x.id !== p.id))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <FieldLabel htmlFor="notification-member-search">Procurar atleta</FieldLabel>
      <Input
        id="notification-member-search"
        type="search"
        value={search}
        placeholder="Nome, email ou telefone"
        aria-busy={loading}
        onChange={(e) => setSearch(e.target.value)}
      />
      <ul className="max-h-56 overflow-y-auto rounded-md border border-line" aria-label="Resultados" aria-busy={loading}>
        {results.length === 0 ? (
          <li className="p-3 text-sm text-muted">
            {loading ? "A procurar..." : "Nenhum atleta ativo encontrado."}
          </li>
        ) : (
          results.map((m) => (
            <li key={m.id} className="border-b border-line last:border-b-0">
              <label className="flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm hover:bg-white/5">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={pickedIds.has(m.id)}
                  onChange={(e) =>
                    onChange(e.target.checked ? [...picked, m] : picked.filter((x) => x.id !== m.id))
                  }
                />
                {m.fullName}
              </label>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
