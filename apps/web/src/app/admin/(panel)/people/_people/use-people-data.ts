"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { can } from "@vh/shared";
import { useSiteLimits } from "@/hooks/use-site-limits";
import { useTranslationSummary } from "@/hooks/use-translation-summary";
import { useDeeplStatus } from "@/hooks/use-deepl-status";
import { normalizeRole } from "@/lib/roles";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useListLoading } from "@/hooks/use-admin-list-load";
import type { Modality } from "@/lib/site-content";
import type { Person } from "./types";

/** Session, permissions, the people and modalities lists and the save helpers. */
export function usePeopleData() {
  const { data: session } = authClient.useSession();
  // Página inicial › «Destaques por omissão»: how many people show when none is marked
  // (default 3 until loaded). Marked people are not capped.
  const featuredMax = useSiteLimits(Boolean(session)).limits.homeFeaturedMax;
  const userId = session?.user?.id ?? null;
  const canTranslate = can(
    normalizeRole((session?.user as { role?: string } | undefined)?.role),
    "sistema.traducoes",
  );
  const { summary, refresh: refreshTranslationSummary } = useTranslationSummary("person", canTranslate);
  const { deeplConfigured } = useDeeplStatus(canTranslate);
  const [people, setPeople] = useState<Person[]>([]);
  const [modalities, setModalities] = useState<Modality[]>([]);
  const { toast, dismiss, saving, run, showError, showSuccess } = useAdminSave();
  const { loading, runLoad } = useListLoading();

  async function load() {
    const [data, mods] = await Promise.all([
      adminFetch<Person[]>("/api/admin/people"),
      adminFetch<Modality[]>("/api/admin/modalities"),
    ]);
    setPeople(data);
    setModalities(mods.filter((m) => m.published !== false));
    return data;
  }

  return {
    session,
    featuredMax,
    userId,
    canTranslate,
    summary,
    refreshTranslationSummary,
    deeplConfigured,
    people,
    setPeople,
    modalities,
    setModalities,
    toast,
    dismiss,
    saving,
    run,
    showError,
    showSuccess,
    loading,
    runLoad,
    load,
  };
}

export type PeopleData = ReturnType<typeof usePeopleData>;
