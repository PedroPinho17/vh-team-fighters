"use client";

import { useId, useState, type FormEvent } from "react";
import { adminFetch } from "@/lib/admin-api";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export type PermanentDeleteTarget = {
  id: string;
  fullName: string;
};

type Props = {
  target: PermanentDeleteTarget;
  onClose: () => void;
  onDeleted: (fullName: string) => void;
};

/**
 * SUPER_ADMIN confirmation to permanently erase an archived (LEFT) athlete.
 * The confirm button stays disabled until the typed name matches exactly (trimmed).
 */
export function PermanentDeleteMemberDialog({ target, onClose, onDeleted }: Props) {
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
      await adminFetch(`/api/admin/members/${encodeURIComponent(target.id)}/permanent`, {
        method: "DELETE",
        body: JSON.stringify({ confirmName: expected }),
      });
      onDeleted(expected);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível eliminar o atleta.");
      setBusy(false);
    }
  }

  return (
    <AdminModal
      title={`Eliminar definitivamente «${expected}»?`}
      description="Esta ação apaga o atleta e todo o histórico associado (pagamentos, inscrição, modalidades, notificações). A conta de acesso, se existir, mantém-se. Não é possível anular."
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
            {busy ? "A eliminar…" : "Eliminar definitivamente"}
          </Button>
        </ModalActions>
      </form>
    </AdminModal>
  );
}
