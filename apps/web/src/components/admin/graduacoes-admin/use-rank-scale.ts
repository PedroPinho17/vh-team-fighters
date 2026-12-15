"use client";

import { useState } from "react";
import { DEFAULT_BELT_PRESET } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import type { RankRef } from "@/lib/graduacoes-admin";
import { rankFormErrors, reorderedRankIds } from "./utils";
import type { GraduacoesData } from "./use-graduacoes-data";

/** Belt scale of the modality: preset, add, edit, delete and reorder. */
export function useRankScale(base: GraduacoesData) {
  const { run, modalityId, ranks, refresh } = base;
  const [rankModal, setRankModal] = useState<"create" | RankRef | null>(null);
  const [rankForm, setRankForm] = useState({ name: "", colorHex: "#F8FAFC" });
  const [rankErrors, setRankErrors] = useState<Record<string, string>>({});

  async function applyPreset() {
    if (!(await confirm({ text: "Criar a escala padrão de cintos nesta modalidade?" }))) return;
    const ok = await run(
      () =>
        adminFetch("/api/admin/graduations/ranks/preset", {
          method: "POST",
          body: JSON.stringify({ modalityId }),
        }),
      { tags: ADMIN_AREA_TAGS.graduacoes, message: "Escala padrão criada." },
    );
    if (ok) await refresh();
  }

  function openRankModal(existing?: RankRef) {
    setRankErrors({});
    if (existing) {
      setRankModal(existing);
      setRankForm({ name: existing.name, colorHex: existing.colorHex });
    } else {
      setRankModal("create");
      setRankForm({ name: "", colorHex: DEFAULT_BELT_PRESET[0]?.colorHex ?? "#F8FAFC" });
    }
  }

  async function saveRank() {
    const errors = rankFormErrors(rankForm);
    setRankErrors(errors);
    if (Object.keys(errors).length) return;

    const ok = await run(
      () =>
        rankModal && rankModal !== "create"
          ? adminFetch(`/api/admin/graduations/ranks/${rankModal.id}`, {
              method: "PATCH",
              body: JSON.stringify({
                name: rankForm.name.trim(),
                colorHex: rankForm.colorHex,
              }),
            })
          : adminFetch("/api/admin/graduations/ranks", {
              method: "POST",
              body: JSON.stringify({
                modalityId,
                name: rankForm.name.trim(),
                colorHex: rankForm.colorHex,
                sortOrder: ranks.length,
              }),
            }),
      { tags: ADMIN_AREA_TAGS.graduacoes, message: "Nível guardado." },
    );
    if (ok) {
      setRankModal(null);
      await refresh();
    }
  }

  async function deleteRank(rank: RankRef) {
    if (
      !(await confirmDanger({
        text: `Apagar o nível «${rank.name}»? Esta ação não se pode anular.`,
      }))
    ) {
      return;
    }
    const ok = await run(
      () => adminFetch(`/api/admin/graduations/ranks/${rank.id}`, { method: "DELETE" }),
      { tags: ADMIN_AREA_TAGS.graduacoes, kind: "delete", message: "Nível apagado." },
    );
    if (ok) await refresh();
  }

  async function moveRank(rank: RankRef, direction: -1 | 1) {
    const orderedIds = reorderedRankIds(ranks, rank, direction);
    if (!orderedIds) return;
    await run(
      () =>
        adminFetch("/api/admin/graduations/ranks/reorder", {
          method: "PUT",
          body: JSON.stringify({
            modalityId,
            orderedIds,
          }),
        }),
      { tags: ADMIN_AREA_TAGS.graduacoes },
    );
    await refresh();
  }

  return {
    rankModal,
    setRankModal,
    rankForm,
    setRankForm,
    rankErrors,
    setRankErrors,
    applyPreset,
    openRankModal,
    saveRank,
    deleteRank,
    moveRank,
  };
}
