"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { formatDate } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { confirmDanger } from "@/lib/admin-dialog";
import { adminDownload } from "@/lib/billing";
import { focusFirstInvalidField } from "@/lib/form-ux";
import {
  consentSummary,
  defaultConsentBy,
  defaultConsentRole,
  gdprExportPath,
  isMinorOn,
  type ConsentRole,
  type MemberPrivacyInfo,
} from "@/lib/member-privacy";
import { lisbonTodayYmd } from "@/lib/schedule-week";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

type Props = {
  member: MemberPrivacyInfo;
  /** Reloads the athlete after a change. */
  onChanged: () => Promise<void> | void;
  /** Opens the anonymisation confirmation (kept by the parent, above the drawer). */
  onAnonymise: () => void;
  today?: string;
};

function SectionTitle({ children }: { children: string }) {
  return (
    <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted">{children}</p>
  );
}

/** «Privacidade» tab of an athlete: publication consent, data export and anonymisation (RGPD). */
export function MemberPrivacyPanel({ member, onChanged, onAnonymise, today = lisbonTodayYmd() }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const byId = useId();
  const byErrorId = useId();
  const roleHintId = useId();
  const minor = isMinorOn(member.birthDate, today);
  const [role, setRole] = useState<ConsentRole>(defaultConsentRole(member, today));
  const [by, setBy] = useState(defaultConsentBy(member, defaultConsentRole(member, today)));
  const [byError, setByError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<"" | "consent" | "revoke" | "json" | "csv">("");

  if (member.anonymisedAt) {
    return (
      <p className="rounded-md border border-line bg-ink p-3 text-sm text-muted">
        Atleta anonimizado a {formatDate(member.anonymisedAt)}. Os dados pessoais foram apagados; o
        histórico financeiro mantém-se sem identificar a pessoa.
      </p>
    );
  }

  function chooseRole(next: ConsentRole) {
    setRole(next);
    // Keep what was typed, unless it still is the other default name.
    if (!by.trim() || by.trim() === defaultConsentBy(member, role)) setBy(defaultConsentBy(member, next));
  }

  async function grant(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!by.trim()) {
      setByError("Indica quem deu a autorização.");
      requestAnimationFrame(() => focusFirstInvalidField(formRef.current));
      return;
    }
    setByError("");
    setBusy("consent");
    try {
      await adminFetch(`/api/admin/members/${encodeURIComponent(member.id)}/publication-consent`, {
        method: "PUT",
        body: JSON.stringify({ granted: true, role, by: by.trim() }),
      });
      setNotice("Autorização de publicação registada.");
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível registar a autorização.");
    } finally {
      setBusy("");
    }
  }

  async function revoke() {
    const ok = await confirmDanger({
      title: "Retirar a autorização?",
      text: "As graduações deste atleta deixam de aparecer no site.",
      confirmText: "Retirar autorização",
    });
    if (!ok) return;
    setError("");
    setNotice("");
    setBusy("revoke");
    try {
      await adminFetch(`/api/admin/members/${encodeURIComponent(member.id)}/publication-consent`, {
        method: "PUT",
        body: JSON.stringify({ granted: false }),
      });
      setNotice("Autorização retirada.");
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível retirar a autorização.");
    } finally {
      setBusy("");
    }
  }

  async function download(format: "json" | "csv") {
    setError("");
    setNotice("");
    setBusy(format);
    try {
      await adminDownload(gdprExportPath(member.id, format), `dados-atleta.${format}`);
      setNotice(`Dados exportados (${format.toUpperCase()}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível exportar os dados.");
    } finally {
      setBusy("");
    }
  }

  const granted = Boolean(member.publicationConsentAt);

  return (
    <div className="space-y-5">
      {error && (
        <p role="alert" className="rounded-md border border-red-400/40 bg-red-500/10 p-2 text-sm text-red-200">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-md border border-line bg-ink p-2 text-sm text-cream">
          {notice}
        </p>
      )}

      <section>
        <SectionTitle>Autorização de publicação</SectionTitle>
        <p className="text-sm text-cream/90">{consentSummary(member)}</p>
        {granted ? (
          <Button
            className="mt-3"
            size="sm"
            variant="secondary"
            disabled={busy !== ""}
            onClick={() => void revoke()}
          >
            {busy === "revoke" ? "A retirar…" : "Retirar autorização"}
          </Button>
        ) : (
          <form ref={formRef} onSubmit={grant} noValidate className="mt-3 space-y-3 rounded-md border border-line bg-ink p-3">
            <fieldset aria-describedby={roleHintId}>
              <legend className="mb-1 text-sm font-medium text-cream">Quem autorizou</legend>
              <div className="flex flex-wrap gap-4 text-sm text-cream">
                <label className="inline-flex min-h-11 items-center gap-2 sm:pointer-fine:min-h-0">
                  <input
                    type="radio"
                    name={`${byId}-role`}
                    checked={role === "SELF"}
                    disabled={minor}
                    onChange={() => chooseRole("SELF")}
                  />
                  O próprio atleta
                </label>
                <label className="inline-flex min-h-11 items-center gap-2 sm:pointer-fine:min-h-0">
                  <input
                    type="radio"
                    name={`${byId}-role`}
                    checked={role === "GUARDIAN"}
                    onChange={() => chooseRole("GUARDIAN")}
                  />
                  O encarregado de educação
                </label>
              </div>
              <FieldHint id={roleHintId}>
                {minor
                  ? "O atleta é menor de idade: só o encarregado de educação pode autorizar."
                  : "Guarda a autorização assinada (papel ou email) no dossier do clube."}
              </FieldHint>
            </fieldset>
            <div>
              <FieldLabel htmlFor={byId} required>
                Nome de quem autorizou
              </FieldLabel>
              <Input
                id={byId}
                value={by}
                maxLength={200}
                autoComplete="off"
                aria-invalid={byError ? true : undefined}
                aria-describedby={byError ? byErrorId : undefined}
                onChange={(e) => {
                  setBy(e.target.value);
                  if (byError) setByError("");
                }}
              />
              <FieldError id={byErrorId}>{byError}</FieldError>
            </div>
            <p className="text-xs text-muted">A data de hoje fica registada com a autorização.</p>
            <Button type="submit" size="sm" disabled={busy !== ""}>
              {busy === "consent" ? "A registar…" : "Registar autorização"}
            </Button>
          </form>
        )}
      </section>

      <section>
        <SectionTitle>Exportar dados (RGPD)</SectionTitle>
        <p className="text-sm text-muted">
          Tudo o que o clube guarda sobre o atleta: ficha, modalidades, cobranças, pagamentos,
          graduações, notificações e histórico. Fica registado na auditoria.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" disabled={busy !== ""} onClick={() => void download("json")}>
            {busy === "json" ? "A preparar…" : "Descarregar JSON"}
          </Button>
          <Button size="sm" variant="secondary" disabled={busy !== ""} onClick={() => void download("csv")}>
            {busy === "csv" ? "A preparar…" : "Descarregar CSV"}
          </Button>
        </div>
      </section>

      <section>
        <SectionTitle>Anonimizar (direito ao apagamento)</SectionTitle>
        <p className="text-sm text-muted">
          Apaga nome, contactos, NIF, cartão de cidadão, morada, encarregado, notas e fotografia.
          As cobranças e os pagamentos ficam (obrigação fiscal), sem nada que identifique a pessoa.
          Não é possível anular.
        </p>
        {member.status !== "LEFT" && (
          <p className="mt-2 text-sm text-amber-200/90">Arquiva o atleta antes de o anonimizar.</p>
        )}
        <Button
          className="mt-3"
          size="sm"
          variant="destructive"
          disabled={busy !== "" || member.status !== "LEFT"}
          onClick={onAnonymise}
        >
          Anonimizar atleta…
        </Button>
      </section>
    </div>
  );
}
