"use client";

import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { formatCentsAsEuros } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { confirm } from "@/lib/admin-dialog";
import { MEMBER_STATUS_LABEL } from "@/lib/billing";
import { formatEuroDisplay } from "@/lib/billing-ui";
import { ANTI_AUTOFILL_FORM, ANTI_AUTOFILL_INPUT } from "@/lib/anti-autofill";
import { focusFirstInvalidField } from "@/lib/form-ux";
import { routeApiErrors, useFieldErrors, type ApiFieldRule } from "@/hooks/use-field-errors";
import { toggleModalityId } from "@/lib/members-list";
import { allOptionsSelected, selectAllKeepingUnlisted } from "@/lib/bulk-select";
import { SelectAllNone } from "@/components/admin/select-all-none";
import {
  type AthletePricing,
  type DuplicateConflict,
  type NewAthleteForm,
  type NewAthletePrefill,
  MODALITY_CHANGE_HINT,
  PAYMENTS_OFF_MESSAGE,
  REACTIVATE_CONFIRM_TEXT,
  REGISTRATION_MODE_OPTIONS,
  WAIVER_REASON_MAX,
  buildNewAthleteBody,
  buildReactivateBody,
  canReactivate,
  duplicateConflict,
  duplicateModalTitle,
  emptyNewAthleteForm,
  firstPaymentSummary,
  matchedByLabel,
  newAthleteFieldErrors,
  pricingPath,
} from "@/lib/new-athlete";
import { TrainingPlanSelect, useTrainingPlans } from "@/components/admin/training-plan-select";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { EuroInput } from "@/components/ui/euro-input";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { DateField } from "@/components/ui/date-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export type NewAthleteModality = { id: string; name: string };

export type NewAthleteOutcome =
  | { kind: "created"; memberId: string; fullName: string }
  | { kind: "reactivated"; memberId: string; fullName: string };

function lisbonToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * The single «Novo atleta» form: personal data, modalities (at least one), start date,
 * notes and the «Taxa de inscrição» choice, with a live summary of the first payment.
 * One POST creates the athlete, the modalities, the registration and this month's fee.
 * Also used by «Converter em atleta» (prefilled from the request, linked by enrollmentId).
 */
/** API messages shown under a field of «Novo atleta» (the rest stay above the buttons). */
const NEW_ATHLETE_API_FIELDS: readonly ApiFieldRule[] = [
  ["modalityIds", /modalidade/i],
  ["exemptReason", /isenção/i],
  ["registrationEuros", /inscrição/i],
  ["monthlyEuros", /mensalidade/i],
];

export function NewAthleteModal({
  title = "Novo atleta",
  prefill,
  modalities,
  paymentsEnabled,
  plansEnabled = false,
  onClose,
  onDone,
}: {
  title?: string;
  prefill?: NewAthletePrefill;
  modalities: NewAthleteModality[];
  paymentsEnabled: boolean;
  /** Module «plans»: shows the optional «Plano» select. */
  plansEnabled?: boolean;
  onClose: () => void;
  onDone: (outcome: NewAthleteOutcome) => void | Promise<void>;
}) {
  const ids = useId();
  const fieldErrors = useFieldErrors(`${ids}-f`);
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState<NewAthleteForm>(() => emptyNewAthleteForm(lisbonToday(), prefill));
  const [pricing, setPricing] = useState<AthletePricing | null>(null);
  const [pricingLoading, setPricingLoading] = useState(false);
  const [pricingError, setPricingError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [duplicate, setDuplicate] = useState<DuplicateConflict | null>(null);
  const [showGuardian, setShowGuardian] = useState(false);
  /** The fee is prefilled once from the settings; after that it is the admin's value. */
  const feeTouched = useRef(false);

  const withPlans = plansEnabled && paymentsEnabled;
  const trainingPlans = useTrainingPlans(withPlans);
  const planId = withPlans ? form.trainingPlanId : "";
  const modalityKey = form.modalityIds.join(",");
  useEffect(() => {
    if (!paymentsEnabled || !modalityKey) {
      setPricing(null);
      setPricingError("");
      return;
    }
    let cancelled = false;
    setPricingLoading(true);
    const timer = setTimeout(() => {
      adminFetch<AthletePricing>(pricingPath(modalityKey.split(","), planId))
        .then((data) => {
          if (cancelled) return;
          setPricing(data);
          setPricingError("");
          if (!feeTouched.current) {
            setForm((f) => ({
              ...f,
              registrationEuros: formatCentsAsEuros(data.registrationFeeCents),
            }));
          }
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setPricing(null);
          setPricingError(err instanceof Error ? err.message : "Não foi possível calcular a mensalidade.");
        })
        .finally(() => {
          if (!cancelled) setPricingLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [modalityKey, paymentsEnabled, planId]);

  const summary = firstPaymentSummary(
    form,
    pricing,
    trainingPlans.find((p) => p.id === planId)?.name,
  );
  const enrollmentId = prefill?.enrollmentId;

  function update<K extends keyof NewAthleteForm>(key: K, value: NewAthleteForm[K]) {
    fieldErrors.clear(key);
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (key === "email" && !String(value).trim()) next.sendWelcomeEmail = false;
      return next;
    });
  }

  const hasEmail = Boolean(form.email.trim());

  async function create(force: boolean) {
    setBusy(true);
    setError("");
    try {
      const created = await adminFetch<{ id: string; fullName: string }>("/api/admin/members", {
        method: "POST",
        body: JSON.stringify(buildNewAthleteBody(form, pricing, { enrollmentId, force, plansEnabled: withPlans })),
      });
      await onDone({ kind: "created", memberId: created.id, fullName: created.fullName ?? form.fullName.trim() });
    } catch (err) {
      const conflict = duplicateConflict(err);
      if (conflict) setDuplicate(conflict);
      else {
        const routed = routeApiErrors(err, NEW_ATHLETE_API_FIELDS, "Não foi possível criar o atleta.");
        fieldErrors.show(routed.fields, formRef.current);
        setError(routed.form);
      }
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    setError("");
    if (fieldErrors.show(newAthleteFieldErrors(form, pricing) as Record<string, string>, formEl)) return;
    if (!formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    setDuplicate(null);
    await create(false);
  }

  async function createAnyway() {
    setDuplicate(null);
    await create(true);
  }

  function closeDuplicate() {
    setDuplicate(null);
  }

  async function reactivate(matchId: string, fullName: string) {
    const ok = await confirm({ title: `Reativar ${fullName}?`, text: REACTIVATE_CONFIRM_TEXT, confirmText: "Reativar" });
    if (!ok) return;
    setBusy(true);
    setError("");
    try {
      await adminFetch(`/api/admin/members/${encodeURIComponent(matchId)}`, {
        method: "PATCH",
        body: JSON.stringify(buildReactivateBody(form, enrollmentId)),
      });
      await onDone({ kind: "reactivated", memberId: matchId, fullName });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível reativar o atleta.");
    } finally {
      setBusy(false);
    }
  }

  if (!paymentsEnabled) {
    return (
      <AdminModal title={title} onClose={onClose} size="md">
        <p role="alert" className="text-sm text-cream/85">
          {PAYMENTS_OFF_MESSAGE}
        </p>
        <ModalActions>
          <Button type="button" variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </ModalActions>
      </AdminModal>
    );
  }

  const fid = (name: string) => `${ids}-${name}`;

  return (
    <AdminModal title={title} onClose={onClose} size="lg">
      <form ref={formRef} onSubmit={onSubmit} className="space-y-4 text-cream" noValidate {...ANTI_AUTOFILL_FORM}>
        <div>
          <FieldLabel htmlFor={fid("name")} required>
            Nome completo
          </FieldLabel>
          <Input
            id={fid("name")}
            value={form.fullName}
            onChange={(e) => update("fullName", e.target.value)}
            required
            minLength={2}
            maxLength={120}
            {...ANTI_AUTOFILL_INPUT}
            {...fieldErrors.field("fullName")}
          />
          <FieldError id={fieldErrors.errorId("fullName")}>{fieldErrors.errors.fullName}</FieldError>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <FieldLabel htmlFor={fid("email")}>Email</FieldLabel>
            <Input
              id={fid("email")}
              type="email"
              inputMode="email"
              maxLength={254}
              value={form.email}
              onChange={(e) => update("email", e.target.value)}
              {...ANTI_AUTOFILL_INPUT}
              {...fieldErrors.field("email")}
            />
            <FieldError id={fieldErrors.errorId("email")}>{fieldErrors.errors.email}</FieldError>
          </div>
          <div>
            <FieldLabel htmlFor={fid("phone")}>Telefone</FieldLabel>
            <Input
              id={fid("phone")}
              type="tel"
              inputMode="tel"
              maxLength={40}
              value={form.phone}
              onChange={(e) => update("phone", e.target.value)}
              {...ANTI_AUTOFILL_INPUT}
              {...fieldErrors.field("phone")}
            />
            <FieldError id={fieldErrors.errorId("phone")}>{fieldErrors.errors.phone}</FieldError>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <FieldLabel htmlFor={fid("birth")}>Data de nascimento</FieldLabel>
            <DateField
              id={fid("birth")}
              value={form.birthDate || null}
              onChange={(iso) => update("birthDate", iso ?? "")}
              birthDate
              clearable
            />
          </div>
          <div>
            <FieldLabel htmlFor={fid("joined")} required>
              Data de entrada
            </FieldLabel>
            <DateField
              id={fid("joined")}
              value={form.joinedAt || null}
              onChange={(iso) => update("joinedAt", iso ?? "")}
              required
              invalid={Boolean(fieldErrors.errors.joinedAt)}
              aria-describedby={fieldErrors.field("joinedAt")["aria-describedby"]}
            />
            <FieldError id={fieldErrors.errorId("joinedAt")}>{fieldErrors.errors.joinedAt}</FieldError>
          </div>
        </div>

        <div className="rounded-md border border-line">
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-between px-3 py-2 text-left text-sm font-medium sm:pointer-fine:min-h-0"
            aria-expanded={showGuardian}
            aria-controls={fid("guardian")}
            onClick={() => setShowGuardian((v) => !v)}
          >
            Encarregado de educação
            <span className="text-muted" aria-hidden>
              {showGuardian ? "−" : "+"}
            </span>
          </button>
          {showGuardian && (
            <div id={fid("guardian")} className="grid gap-3 border-t border-line p-3 md:grid-cols-3">
              <div>
                <FieldLabel htmlFor={fid("g-name")}>Nome</FieldLabel>
                <Input
                  id={fid("g-name")}
                  value={form.guardianName}
                  onChange={(e) => update("guardianName", e.target.value)}
                  {...ANTI_AUTOFILL_INPUT}
                />
              </div>
              <div>
                <FieldLabel htmlFor={fid("g-phone")}>Telefone</FieldLabel>
                <Input
                  id={fid("g-phone")}
                  type="tel"
                  inputMode="tel"
                  value={form.guardianPhone}
                  onChange={(e) => update("guardianPhone", e.target.value)}
                  {...ANTI_AUTOFILL_INPUT}
                  {...fieldErrors.field("guardianPhone")}
                />
                <FieldError id={fieldErrors.errorId("guardianPhone")}>{fieldErrors.errors.guardianPhone}</FieldError>
              </div>
              <div>
                <FieldLabel htmlFor={fid("g-email")}>Email</FieldLabel>
                <Input
                  id={fid("g-email")}
                  type="email"
                  inputMode="email"
                  value={form.guardianEmail}
                  onChange={(e) => update("guardianEmail", e.target.value)}
                  {...ANTI_AUTOFILL_INPUT}
                  {...fieldErrors.field("guardianEmail")}
                />
                <FieldError id={fieldErrors.errorId("guardianEmail")}>{fieldErrors.errors.guardianEmail}</FieldError>
              </div>
            </div>
          )}
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">
            Modalidades<span className="text-accent-bright" aria-hidden> *</span>
            <span className="sr-only"> (obrigatório, pelo menos uma)</span>
          </legend>
          <p className="text-xs text-muted" id={fid("modalities-hint")}>
            {MODALITY_CHANGE_HINT}
          </p>
          {modalities.length > 0 ? (
            <SelectAllNone
              noun="modalidades"
              allSelected={allOptionsSelected(modalities, form.modalityIds)}
              noneSelected={form.modalityIds.length === 0}
              onSelectAll={() =>
                update("modalityIds", selectAllKeepingUnlisted(modalities, form.modalityIds))
              }
              onSelectNone={() => update("modalityIds", [])}
            />
          ) : null}
          <div className="flex flex-wrap gap-2">
            {modalities.map((mod) => {
              const checked = form.modalityIds.includes(mod.id);
              return (
                <label
                  key={mod.id}
                  className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm sm:pointer-fine:min-h-0 ${
                    checked ? "border-accent bg-accent/20 text-cream" : "border-line-strong text-cream/75"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="accent-accent"
                    checked={checked}
                    onChange={() => update("modalityIds", toggleModalityId(form.modalityIds, mod.id))}
                    {...fieldErrors.field("modalityIds", fid("modalities-hint"))}
                  />
                  {mod.name}
                </label>
              );
            })}
            {!modalities.length && <p className="text-xs text-muted">Sem modalidades. Cria-as em Modalidades.</p>}
          </div>
          <FieldError id={fieldErrors.errorId("modalityIds")}>{fieldErrors.errors.modalityIds}</FieldError>
          {pricingError && (
            <p role="alert" className="text-sm text-red-200">
              {pricingError}
            </p>
          )}
          {pricing && !pricing.priced && (
            <div className="space-y-1 rounded-md border border-amber-400/40 bg-amber-500/10 p-3">
              <p className="text-sm text-amber-100">
                {pricing.missingPriceGroup
                  ? "Uma ou mais modalidades não têm grupo de preço. Indica a mensalidade deste atleta."
                  : "As modalidades escolhidas não têm preço. Indica a mensalidade deste atleta."}
              </p>
              <FieldLabel htmlFor={fid("monthly")} required>
                Mensalidade
              </FieldLabel>
              <EuroInput
                id={fid("monthly")}
                value={form.monthlyEuros}
                onChange={(v) => update("monthlyEuros", v)}
                required
                className="border-line-strong bg-field text-cream sm:max-w-40"
                {...fieldErrors.field("monthlyEuros")}
              />
              <FieldError id={fieldErrors.errorId("monthlyEuros")}>{fieldErrors.errors.monthlyEuros}</FieldError>
            </div>
          )}
        </fieldset>

        {withPlans && (
          <TrainingPlanSelect
            id={fid("plan")}
            value={form.trainingPlanId}
            onChange={(v) => update("trainingPlanId", v)}
            plans={trainingPlans}
          />
        )}

        <fieldset className="space-y-2 rounded-md border border-line p-3">
          <legend className="px-1 text-sm font-medium">Taxa de inscrição</legend>
          {REGISTRATION_MODE_OPTIONS.map((option) => (
            <div key={option.value}>
              <label className="flex min-h-11 cursor-pointer items-start gap-2 py-1 text-sm sm:pointer-fine:min-h-0">
                <input
                  type="radio"
                  name={fid("registration")}
                  className="mt-1 accent-accent"
                  value={option.value}
                  checked={form.registrationMode === option.value}
                  onChange={() => update("registrationMode", option.value)}
                  aria-describedby={fid(`reg-${option.value}`)}
                />
                <span>
                  {option.label}
                  <span id={fid(`reg-${option.value}`)} className="block text-xs text-muted">
                    {option.hint}
                  </span>
                </span>
              </label>
              {option.value === "CHARGE" && form.registrationMode === "CHARGE" && (
                <div className="ml-6 mt-1">
                  <FieldLabel htmlFor={fid("fee")} required>
                    Valor da inscrição
                  </FieldLabel>
                  <EuroInput
                    id={fid("fee")}
                    value={form.registrationEuros}
                    onChange={(v) => {
                      feeTouched.current = true;
                      update("registrationEuros", v);
                    }}
                    aria-required="true"
                    className="border-line-strong bg-field text-cream sm:max-w-40"
                    {...fieldErrors.field("registrationEuros")}
                  />
                  <FieldError id={fieldErrors.errorId("registrationEuros")}>
                    {fieldErrors.errors.registrationEuros}
                  </FieldError>
                  {pricing && (
                    <p className="mt-1 text-xs text-muted">
                      Valor definido nas Definições: {formatEuroDisplay(pricing.registrationFeeCents)}.
                    </p>
                  )}
                </div>
              )}
              {option.value === "EXEMPT" && form.registrationMode === "EXEMPT" && (
                <div className="ml-6 mt-1">
                  <FieldLabel htmlFor={fid("exempt")} required>
                    Motivo da isenção
                  </FieldLabel>
                  <Input
                    id={fid("exempt")}
                    value={form.exemptReason}
                    onChange={(e) => update("exemptReason", e.target.value)}
                    maxLength={WAIVER_REASON_MAX}
                    required
                    placeholder="Ex.: filho de treinador"
                    {...ANTI_AUTOFILL_INPUT}
                    {...fieldErrors.field("exemptReason")}
                  />
                  <FieldError id={fieldErrors.errorId("exemptReason")}>{fieldErrors.errors.exemptReason}</FieldError>
                </div>
              )}
            </div>
          ))}
        </fieldset>

        <div>
          <FieldLabel htmlFor={fid("notes")}>Notas internas</FieldLabel>
          <Textarea
            id={fid("notes")}
            value={form.notes}
            onChange={(e) => update("notes", e.target.value)}
            rows={3}
            maxLength={2000}
          />
        </div>

        {hasEmail && (
          <label className="flex min-h-11 cursor-pointer items-start gap-2 text-sm sm:pointer-fine:min-h-0">
            <input
              type="checkbox"
              className="mt-1 accent-accent"
              checked={form.sendWelcomeEmail}
              onChange={(e) => update("sendWelcomeEmail", e.target.checked)}
            />
            <span>Enviar email de boas-vindas ao atleta</span>
          </label>
        )}

        <div aria-live="polite" className="rounded-md border border-line bg-ink p-3 text-sm">
          {summary ? (
            <p className="text-cream">{summary}</p>
          ) : pricingLoading ? (
            <p className="text-muted">A calcular a mensalidade…</p>
          ) : (
            <p className="text-muted">Escolhe as modalidades para ver o primeiro pagamento.</p>
          )}
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-200">
            {error}
          </p>
        )}

        <ModalActions>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "A guardar…" : "Criar atleta"}
          </Button>
        </ModalActions>
      </form>

      {duplicate && (
        <AdminModal
          title={duplicateModalTitle(duplicate.matches)}
          size="md"
          onClose={closeDuplicate}
        >
          <ul className="space-y-3 text-sm text-cream">
            {duplicate.matches.map((match) => (
              <li key={match.id} className="space-y-2 rounded-md border border-line bg-ink/40 p-3">
                <p>
                  <strong>{match.fullName}</strong>
                  <span className="text-cream/70"> · {MEMBER_STATUS_LABEL[match.status] ?? match.status}</span>
                </p>
                {canReactivate(match) ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      closeDuplicate();
                      void reactivate(match.id, match.fullName);
                    }}
                  >
                    Reativar este atleta
                  </Button>
                ) : (
                  <Link
                    href={`/admin/${match.isAthlete ? "atletas" : "socios"}?registo=${encodeURIComponent(match.id)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-accent-bright underline"
                  >
                    Ver registo
                  </Link>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            Mesmo {matchedByLabel(duplicate.matches[0] ?? { matchedBy: [] })}. Só deves criar outro registo se for
            outra pessoa (por exemplo, irmãos com o email dos pais).
          </p>
          <ModalActions>
            <Button type="button" variant="outline" onClick={closeDuplicate} disabled={busy}>
              Voltar
            </Button>
            <Button type="button" disabled={busy} onClick={() => void createAnyway()}>
              Criar mesmo assim
            </Button>
          </ModalActions>
        </AdminModal>
      )}
    </AdminModal>
  );
}
