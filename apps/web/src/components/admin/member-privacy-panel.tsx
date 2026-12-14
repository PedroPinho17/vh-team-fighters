"use client";

import { useId, useState, type FormEvent } from "react";
import { formatDate } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { confirmDanger } from "@/lib/admin-dialog";
import { adminDownload } from "@/lib/billing";
import {
  CONSENT_ROLE_LABEL,
  consentSummary,
  defaultConsentBy,
  defaultConsentRole,
  gdprExportPath,
  type MemberPrivacyInfo,
} from "@/lib/member-privacy";
import { lisbonTodayYmd } from "@/lib/schedule-week";
import { Button } from "@/components/ui/button";
import { FieldHint } from "@/components/ui/field";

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
  const hintId = useId();
  // Who authorises follows from the athlete's record: the guardian for a minor, else the athlete.
  const role = defaultConsentRole(member, today);
  const by = defaultConsentBy(member, role);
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

  async function grant(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!by) return;
    setBusy("consent");
    try {
      await adminFetch(`/api/admin/members/${encodeURIComponent(member.id)}/publication-consent`, {
        method: "PUT",
        body: JSON.stringify({ granted: true, role, by }),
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
          <form onSubmit={grant} className="mt-3 space-y-3 rounded-md border border-line bg-ink p-3">
            <FieldHint id={hintId}>
              {by
                ? `Fica registada em nome de ${by} (${CONSENT_ROLE_LABEL[role]}), com a data de hoje. Guarda a autorização assinada (papel ou email) no dossier do clube.`
                : "O atleta é menor de idade: só o encarregado de educação pode autorizar. Preenche o nome do encarregado na ficha do atleta antes de registar."}
            </FieldHint>
            <Button type="submit" size="sm" disabled={busy !== "" || !by} aria-describedby={hintId}>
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
