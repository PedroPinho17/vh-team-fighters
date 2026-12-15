"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import type { AthleteGraduationRow, GraduacoesTab, RankRef, SessionListRow } from "@/lib/graduacoes-admin";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { useAdminToast } from "@/components/admin/admin-toast";
import type { ModalityOption } from "./types";
import { athletesQuery } from "./utils";

/** Modalities, the chosen one and its ranks, athletes and sessions. */
export function useGraduacoesData() {
  const { run, saving } = useAdminSave();
  const { showError, showSuccess } = useAdminToast();
  const { loading, runLoad } = useListLoading(true);
  const [modalities, setModalities] = useState<ModalityOption[]>([]);
  const [modalityId, setModalityId] = useState("");
  const [tab, setTab] = useState<GraduacoesTab>("atletas");
  const [ranks, setRanks] = useState<RankRef[]>([]);
  const [athletes, setAthletes] = useState<AthleteGraduationRow[]>([]);
  const [sessions, setSessions] = useState<SessionListRow[]>([]);
  const [search, setSearch] = useState("");
  const [rankFilter, setRankFilter] = useState("all");

  const modalityName = useMemo(
    () => modalities.find((m) => m.id === modalityId)?.name ?? "modalidade",
    [modalities, modalityId],
  );

  const loadModalities = useCallback(async () => {
    const rows = await adminFetch<ModalityOption[]>("/api/admin/modalities");
    setModalities(rows);
    setModalityId((prev) => prev || rows[0]?.id || "");
  }, []);

  const loadRanks = useCallback(async (id: string) => {
    if (!id) {
      setRanks([]);
      return;
    }
    setRanks(
      await adminFetch<RankRef[]>(
        `/api/admin/graduations/ranks?modalityId=${encodeURIComponent(id)}`,
      ),
    );
  }, []);

  const loadAthletes = useCallback(async (id: string, q: string, rankId: string) => {
    if (!id) {
      setAthletes([]);
      return;
    }
    const params = athletesQuery(id, q, rankId);
    setAthletes(
      await adminFetch<AthleteGraduationRow[]>(
        `/api/admin/graduations/members?${params.toString()}`,
      ),
    );
  }, []);

  const loadSessions = useCallback(async (id: string) => {
    if (!id) {
      setSessions([]);
      return;
    }
    setSessions(
      await adminFetch<SessionListRow[]>(
        `/api/admin/graduations/sessions?modalityId=${encodeURIComponent(id)}`,
      ),
    );
  }, []);

  const refresh = useCallback(async () => {
    if (!modalityId) return;
    await runLoad(async () => {
      await Promise.all([
        loadRanks(modalityId),
        loadAthletes(modalityId, search, rankFilter),
        loadSessions(modalityId),
      ]);
    });
  }, [loadAthletes, loadRanks, loadSessions, modalityId, rankFilter, runLoad, search]);

  useEffect(() => {
    loadModalities().catch(() => showError("Não foi possível carregar modalidades."));
  }, [loadModalities, showError]);

  useEffect(() => {
    void refresh();
  }, [modalityId]); // eslint-disable-line react-hooks/exhaustive-deps -- reload when modality changes

  useEffect(() => {
    if (!modalityId || tab !== "atletas") return;
    loadAthletes(modalityId, search, rankFilter).catch(() => undefined);
  }, [search, rankFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    run,
    saving,
    showError,
    showSuccess,
    loading,
    runLoad,
    modalities,
    setModalities,
    modalityId,
    setModalityId,
    tab,
    setTab,
    ranks,
    setRanks,
    athletes,
    setAthletes,
    sessions,
    setSessions,
    search,
    setSearch,
    rankFilter,
    setRankFilter,
    modalityName,
    loadModalities,
    loadRanks,
    loadAthletes,
    loadSessions,
    refresh,
  };
}

export type GraduacoesData = ReturnType<typeof useGraduacoesData>;
