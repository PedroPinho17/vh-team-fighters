"use client";

import { useId, useState, type FormEvent } from "react";
import { adminFetch } from "@/lib/admin-api";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export type AnonymiseTarget = { id: string; fullName: string };

type Props = {
  target: AnonymiseTarget;
  onClose: () => void;
  onAnonymised: (fullName: string) => void;
};

/**
 * Confirmation of the anonymisation (RGPD art. 17) of an archived athlete. The button stays
 * disabled until the typed name matches exactly (trimmed).
 */
export function AnonymiseMemberDialog({ target, onClose, onAnonymised }: Props) {
  const inputId = useId();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const expected = target.fullName.trim();
  const matches = typed.trim() === expected;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!matches || busy) return;
    setBusy(true);
    setError("");
    try {
      await adminFetch(`/api/admin/members/${encodeURIComponent(target.id)}/anonymise`, {
        method: "POST",
        body: JSON.stringify({ confirmName: expected }),
      });
      onAnonymised(expected);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível anonimizar o atleta.");
      setBusy(false);
    }
  }

  return (
    <AdminModal
      title={`Anonimizar «${expected}»?`}
      description="Os dados pessoais do atleta são apagados e o nome sai da auditoria. As cobranças e os pagamentos ficam, sem identificar a pessoa. Não é possível anular."
      error={error || undefined}
      onClose={busy ? () => undefined : onClose}
      size="md"
    >
      <form onSubmit={onSubmit} className="space-y-3" noValidate>
        <div>
          <FieldLabel htmlFor={inputId} required>
            Escreva o nome do atleta para confirmar
          </FieldLabel>
          <Input
            id={inputId}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            disabled={busy}
            aria-invalid={Boolean(error) || undefined}
          />
        </div>
        <ModalActions>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="destructive" disabled={!matches || busy}>
            {busy ? "A anonimizar…" : "Anonimizar"}
          </Button>
        </ModalActions>
      </form>
    </AdminModal>
  );
}
