"use client";

import { FormEvent, useEffect, useState } from "react";
import { MAX_CHARGE_AMOUNT_CENTS, formatCentsAsEuros } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { focusFirstInvalidField } from "@/lib/form-ux";
import type { AdminPlan, ChargeRow, MemberListItem } from "@/lib/billing";
import {
  buildChargeOverrideBody,
  buildChargeUpdateBody,
  buildOneOffBody,
  canEditChargeAmount,
  chargePeriodLabel,
  formatEuroDisplay,
  oneOffFieldErrors,
} from "@/lib/billing-ui";
import type { FieldErrors } from "./use-pagamentos";

/** One-off charge («Nova cobrança»), charge edits and deletion. */
export function useChargeEditing({
  load,
  setBusy,
  setMsg,
  setModalError,
  chargeErrors,
}: {
  load: () => Promise<void>;
  setBusy: (busy: boolean) => void;
  setMsg: (msg: string) => void;
  setModalError: (message: string) => void;
  chargeErrors: FieldErrors;
}) {
  // One-off charge ("Nova cobrança")
  const [newOpen, setNewOpen] = useState(false);
  const [newMemberSearch, setNewMemberSearch] = useState("");
  const [newMembers, setNewMembers] = useState<MemberListItem[]>([]);
  const [newMemberId, setNewMemberId] = useState("");
  const [newPlans, setNewPlans] = useState<AdminPlan[]>([]);
  const [newPlanId, setNewPlanId] = useState("");
  const [newEuros, setNewEuros] = useState("");
  const [newDueDate, setNewDueDate] = useState("");
  const [newDescription, setNewDescription] = useState("");

  // Edit charge
  const [editCharge, setEditCharge] = useState<ChargeRow | null>(null);
  const [editEuros, setEditEuros] = useState("");
  const [editDueDate, setEditDueDate] = useState("");
  const [editReason, setEditReason] = useState("");
  const [editAmountError, setEditAmountError] = useState("");

  // Member picker of the one-off modal: debounced server-side search.
  useEffect(() => {
    if (!newOpen) return;
    let cancelled = false;
    const handle = setTimeout(() => {
      const qs = new URLSearchParams({ limit: "20" });
      if (newMemberSearch.trim()) qs.set("search", newMemberSearch.trim());
      adminFetch<{ items: MemberListItem[] }>(`/api/admin/members?${qs}`)
        .then((data) => {
          if (!cancelled) setNewMembers(data.items ?? []);
        })
        .catch(() => {
          if (!cancelled) setNewMembers([]);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [newOpen, newMemberSearch]);

  function openNew() {
    setModalError("");
    setNewMemberSearch("");
    setNewMemberId("");
    setNewPlanId("");
    setNewEuros("");
    setNewDueDate(new Date().toISOString().slice(0, 10));
    setNewDescription("");
    setNewOpen(true);
    // Athletes have no plan (their fee comes from the modalities): only quota plans here.
    adminFetch<AdminPlan[]>("/api/admin/plans?kind=MEMBERSHIP&active=true")
      .then((plans) => setNewPlans(plans))
      .catch(() => setNewPlans([]));
  }

  async function submitNew(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    setModalError("");
    if (chargeErrors.show(oneOffFieldErrors({ memberId: newMemberId, euros: newEuros, dueDate: newDueDate }), formEl)) {
      return;
    }
    const body = buildOneOffBody({
      memberId: newMemberId,
      euros: newEuros,
      dueDate: newDueDate,
      planId: newPlanId,
      description: newDescription,
    });
    if (!body) {
      setModalError(
        `Escolhe o sócio e indica um valor (até ${formatEuroDisplay(MAX_CHARGE_AMOUNT_CENTS)}) e uma data de vencimento válidos.`,
      );
      return;
    }
    setBusy(true);
    setMsg("");
    setModalError("");
    try {
      await adminFetch("/api/admin/charges/one-off", {
        method: "POST",
        body: JSON.stringify(body),
      });
      setNewOpen(false);
      setMsg("Cobrança avulsa criada.");
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao criar cobrança.");
    } finally {
      setBusy(false);
    }
  }

  function openEdit(c: ChargeRow) {
    setModalError("");
    setEditAmountError("");
    setEditCharge(c);
    setEditEuros(formatCentsAsEuros(c.amountCents));
    setEditDueDate(c.dueDate.slice(0, 10));
    setEditReason("");
  }

  async function submitEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editCharge) return;
    const formEl = e.currentTarget;
    setEditAmountError("");
    setModalError("");
    const dueBody = buildChargeUpdateBody(editCharge, { dueDate: editDueDate });
    if (!dueBody) {
      chargeErrors.show({ editDue: "Indica uma data de vencimento válida." }, formEl);
      return;
    }
    chargeErrors.reset();
    const amountEditable = canEditChargeAmount(editCharge);
    const override = amountEditable
      ? buildChargeOverrideBody(editCharge, { euros: editEuros, reason: editReason })
      : undefined;
    if (override === null) {
      setEditAmountError(
        editReason.trim()
          ? "Valor inválido (0 a 1.000,00 €)."
          : "Indica o motivo da alteração de valor.",
      );
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    if (Object.keys(dueBody).length === 0 && !override) {
      setModalError("Não há alterações para guardar.");
      return;
    }
    if (
      override &&
      !(await confirm({
        text:
          `Alterar o valor desta cobrança de ${formatCentsAsEuros(editCharge.amountCents)} € para ${formatCentsAsEuros(override.amountCents)} €? ` +
          "O motivo fica registado e a cobrança passa a ter valor manual.",
      }))
    ) {
      return;
    }
    setBusy(true);
    setMsg("");
    setModalError("");
    try {
      if (Object.keys(dueBody).length > 0) {
        await adminFetch(`/api/admin/charges/${editCharge.id}`, {
          method: "PATCH",
          body: JSON.stringify(dueBody),
        });
      }
      if (override) {
        await adminFetch(`/api/admin/charges/${editCharge.id}/override`, {
          method: "PATCH",
          body: JSON.stringify(override),
        });
      }
      setEditCharge(null);
      setMsg("Cobrança atualizada.");
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao atualizar cobrança.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteCharge(c: ChargeRow) {
    if (
      !(await confirmDanger({
        text:
          `Eliminar a cobrança de ${c.member?.fullName ?? "—"} (${chargePeriodLabel(c.period)}, ${formatCentsAsEuros(c.amountCents)} €)? ` +
          "Só é possível se não tiver pagamentos e não estiver paga — nesse caso usa «Isentar». " +
          "A cobrança desaparece da lista e dos totais; a ação fica registada na auditoria.",
      }))
    ) {
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      await adminFetch(`/api/admin/charges/${c.id}`, { method: "DELETE" });
      setMsg("Cobrança eliminada.");
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro ao eliminar cobrança.");
    } finally {
      setBusy(false);
    }
  }

  return {
    newOpen,
    setNewOpen,
    newMemberSearch,
    setNewMemberSearch,
    newMembers,
    setNewMembers,
    newMemberId,
    setNewMemberId,
    newPlans,
    setNewPlans,
    newPlanId,
    setNewPlanId,
    newEuros,
    setNewEuros,
    newDueDate,
    setNewDueDate,
    newDescription,
    setNewDescription,
    editCharge,
    setEditCharge,
    editEuros,
    setEditEuros,
    editDueDate,
    setEditDueDate,
    editReason,
    setEditReason,
    editAmountError,
    setEditAmountError,
    openNew,
    submitNew,
    openEdit,
    submitEdit,
    deleteCharge,
  };
}
