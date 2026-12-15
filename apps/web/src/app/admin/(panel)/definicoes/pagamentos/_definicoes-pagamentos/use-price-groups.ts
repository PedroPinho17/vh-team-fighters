"use client";

import { FormEvent, useMemo } from "react";
import { adminFetch } from "@/lib/admin-api";
import { confirmDanger } from "@/lib/admin-dialog";
import { priceGroupErrors } from "@/lib/billing-settings-form";
import { nextListOrder } from "@/lib/next-list-order";
import { focusFirstInvalidField } from "@/lib/form-ux";
import type { PriceGroup } from "./types";
import {
  emptyGroupForm,
  groupToForm,
  parseGroupPayload,
  refreshPublicPrices,
  simulateMonthlyFee,
} from "./utils";
import type { BillingSettingsData } from "./use-billing-settings-data";

/** Price groups (create, edit, delete), modality groups and the price simulator. */
export function usePriceGroups(base: BillingSettingsData) {
  const {
    settingsErrors,
    simGroupA,
    simGroupB,
    groups,
    setModalities,
    setModalityBusy,
    editingGroupId,
    setEditingGroupId,
    groupForm,
    setGroupForm,
    setBusy,
    setMsg,
    activeGroups,
    load,
  } = base;
  function openNewGroup() {
    settingsErrors.reset();
    setEditingGroupId("new");
    setGroupForm(emptyGroupForm(nextListOrder(groups.map((g) => g.sortOrder))));
  }

  function openEditGroup(g: PriceGroup) {
    settingsErrors.reset();
    setEditingGroupId(g.id);
    setGroupForm(groupToForm(g));
  }

  function closeGroupEditor() {
    setEditingGroupId(null);
    setGroupForm(emptyGroupForm(nextListOrder(groups.map((g) => g.sortOrder))));
  }

  async function saveGroup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    if (settingsErrors.show(priceGroupErrors(groupForm), formEl)) return;
    if (!formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const payload = parseGroupPayload(groupForm);
    if (!payload) return;
    setBusy(true);
    setMsg("");
    try {
      if (editingGroupId === "new") {
        await adminFetch("/api/admin/price-groups", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setMsg("Grupo de preços criado.");
      } else if (editingGroupId) {
        await adminFetch(`/api/admin/price-groups/${editingGroupId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setMsg("Grupo de preços atualizado.");
      }
      refreshPublicPrices();
      await load();
      closeGroupEditor();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro ao guardar o grupo.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteGroup(g: PriceGroup) {
    if (
      !(await confirmDanger({
        text: `Eliminar o grupo «${g.name}»? Só é possível se não estiver associado a modalidades.`,
      }))
    ) {
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      await adminFetch(`/api/admin/price-groups/${g.id}`, { method: "DELETE" });
      setMsg("Grupo eliminado.");
      refreshPublicPrices();
      await load();
      if (editingGroupId === g.id) closeGroupEditor();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro ao eliminar.");
    } finally {
      setBusy(false);
    }
  }

  async function setModalityGroup(modalityId: string, priceGroupId: string | null) {
    setModalityBusy(modalityId);
    setMsg("");
    try {
      await adminFetch(
        `/api/admin/billing-settings/modalities/${encodeURIComponent(modalityId)}/price-group`,
        {
          method: "PATCH",
          body: JSON.stringify({ priceGroupId }),
        },
      );
      setModalities((prev) =>
        prev.map((m) => (m.id === modalityId ? { ...m, priceGroupId } : m)),
      );
      refreshPublicPrices();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro ao associar o grupo.");
    } finally {
      setModalityBusy(null);
    }
  }

  const priceSimulator = useMemo(
    () => simulateMonthlyFee(activeGroups, simGroupA, simGroupB),
    [activeGroups, simGroupA, simGroupB],
  );

  return {
    openNewGroup,
    openEditGroup,
    closeGroupEditor,
    saveGroup,
    deleteGroup,
    setModalityGroup,
    priceSimulator,
  };
}
