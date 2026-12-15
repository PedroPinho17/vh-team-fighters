"use client";

import { useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import type { AthleteGraduationRow } from "@/lib/graduacoes-admin";
import type { HistoryItem } from "./types";
import type { GraduacoesData } from "./use-graduacoes-data";

/** Edit an athlete's rank, history and visibility on the site. */
export function useAthleteEditing(base: GraduacoesData) {
  const { run, modalityId, refresh } = base;
  const [editAthlete, setEditAthlete] = useState<AthleteGraduationRow | null>(null);
  const [editForm, setEditForm] = useState({
    currentRankId: "" as string,
    promotedAt: "",
    showOnPublicPage: false,
    notes: "",
  });
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);

  async function openEdit(row: AthleteGraduationRow) {
    setEditAthlete(row);
    setEditForm({
      currentRankId: row.currentRank?.id ?? "",
      promotedAt: row.promotedAt ?? "",
      showOnPublicPage: row.showOnPublicPage,
      notes: row.notes ?? "",
    });
    setHistoryOpen(false);
    try {
      setHistory(
        await adminFetch<HistoryItem[]>(
          `/api/admin/graduations/members/${row.memberId}/history?modalityId=${encodeURIComponent(modalityId)}`,
        ),
      );
    } catch {
      setHistory([]);
    }
  }

  async function saveAthlete() {
    if (!editAthlete) return;
    const ok = await run(
      () =>
        adminFetch(`/api/admin/graduations/members/${editAthlete.memberId}`, {
          method: "PUT",
          body: JSON.stringify({
            modalityId,
            currentRankId: editForm.currentRankId || null,
            promotedAt: editForm.promotedAt || null,
            showOnPublicPage: editForm.showOnPublicPage,
            notes: editForm.notes.trim() || null,
          }),
        }),
      { tags: ADMIN_AREA_TAGS.graduacoes, message: "Graduação do atleta atualizada." },
    );
    if (ok) {
      setEditAthlete(null);
      await refresh();
    }
  }

  async function togglePublic(row: AthleteGraduationRow, next: boolean) {
    const ok = await run(
      () =>
        adminFetch(`/api/admin/graduations/members/${row.memberId}`, {
          method: "PUT",
          body: JSON.stringify({
            modalityId,
            currentRankId: row.currentRank?.id ?? null,
            promotedAt: row.promotedAt,
            showOnPublicPage: next,
            notes: row.notes,
          }),
        }),
      { tags: ADMIN_AREA_TAGS.graduacoes },
    );
    if (ok) await refresh();
  }

  return {
    editAthlete,
    setEditAthlete,
    editForm,
    setEditForm,
    history,
    setHistory,
    historyOpen,
    setHistoryOpen,
    openEdit,
    saveAthlete,
    togglePublic,
  };
}
