"use client";

import { type FormEvent, useEffect, useState } from "react";
import { plural } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { confirmDanger } from "@/lib/admin-dialog";
import { authClient } from "@/lib/auth-client";
import { isSuperAdmin } from "@/lib/roles";
import { useTrainingPlans } from "@/components/admin/training-plan-select";
import type { PermanentDeleteTarget } from "@/components/admin/permanent-delete-member-dialog";
import type { AnonymiseTarget } from "@/components/admin/anonymise-member-dialog";
import type { PersonRef } from "@/lib/notifications";
import { useFieldErrors } from "@/hooks/use-field-errors";
import {
  type MemberListItem,
  type PlanKind,
  currentPeriodMonth,
  currentPeriodYear,
  adminDownload,
} from "@/lib/billing";
import { exportTruncatedMessage, generatePeriodError } from "@/lib/billing-ui";
import type { NewAthleteOutcome } from "@/components/admin/new-athlete-modal";
import {
  memberExportFallbackName,
  memberExportPath,
  pageAfterRemoval,
  removalOutcome,
  savedMessage,
  syncMemberEstadoInUrl,
} from "@/lib/members-list";
import type { GenerateResult, MembersGridProps } from "./types";
import { useMembersList } from "./use-members-list";
import { useMemberDrawer } from "./use-member-drawer";
import { useMemberForm } from "./use-member-form";

export type FieldErrors = ReturnType<typeof useFieldErrors>;

/** State and actions of the athletes / members screen; the parts in this folder render it. */
export function useMembersGrid({
  mode,
  title,
  subtitle,
  paymentsEnabled,
  membershipEnabled,
  emailRemindersEnabled = false,
  plansEnabled = false,
}: MembersGridProps) {
  const planKind: PlanKind = mode === "athlete" ? "TRAINING" : "MEMBERSHIP";
  const listType = mode;
  const { data: session } = authClient.useSession();
  const canPermanentDelete =
    mode === "athlete" && isSuperAdmin((session?.user as { role?: string } | undefined)?.role);
  const [permanentDelete, setPermanentDelete] = useState<PermanentDeleteTarget | null>(null);
  const [anonymise, setAnonymise] = useState<AnonymiseTarget | null>(null);
  const [newAthleteOpen, setNewAthleteOpen] = useState(false);
  const [importAthletesOpen, setImportAthletesOpen] = useState(false);
  /** «Enviar notificação» (athletes only); a person when opened from the drawer. */
  const [notify, setNotify] = useState<{ preselected?: PersonRef[] } | null>(null);
  const canNotify = mode === "athlete" && paymentsEnabled;
  /** Training plans exist only with «plans» (and «payments») on. */
  const withPlans = plansEnabled && paymentsEnabled;
  const trainingPlans = useTrainingPlans(withPlans && mode === "athlete");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  /** Success confirmation (pt-PT), shown as a banner above the table. */
  const [notice, setNotice] = useState("");
  const memberErrors = useFieldErrors("member");
  const list = useMembersList({ mode, membershipEnabled });
  const {
    items,
    search,
    statusFilter,
    planFilter,
    paymentFilter,
    period,
    page,
    pinned,
    setPinned,
    loadMembers,
    refreshList,
    highlightMember,
  } = list;
  const drawer = useMemberDrawer({
    mode,
    modalityOptions: list.modalityOptions,
    loadMembers,
    setMsg,
    setBusy,
    setNotice,
    memberErrors,
  });
  const { detailId, reloadDrawer, openDetail, closeDetail, showError } = drawer;
  const form = useMemberForm({
    mode,
    membershipEnabled,
    paymentsEnabled,
    withPlans,
    busy,
    setBusy,
    setMsg,
    setNotice,
    setNewAthleteOpen,
    memberErrors,
    refreshList,
    highlightMember,
    detailId,
    reloadDrawer,
    showError,
  });

  const [genOpen, setGenOpen] = useState(false);
  const [genPeriod, setGenPeriod] = useState(
    mode === "athlete" ? currentPeriodMonth() : currentPeriodYear(),
  );
  const [genResult, setGenResult] = useState<string>("");

  // «Ver atleta» links from other pages: /admin/atletas?registo=<id> opens the detail.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("registo");
    if (id) openDetail(id);
    // Only on the first render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep ?estado= in sync for Atletas (refresh / shared links).
  useEffect(() => {
    if (mode !== "athlete") return;
    syncMemberEstadoInUrl(statusFilter);
  }, [mode, statusFilter]);

  async function onNewAthleteDone(outcome: NewAthleteOutcome) {
    setNewAthleteOpen(false);
    setMsg("");
    if (outcome.kind === "reactivated") {
      setNotice(`${outcome.fullName} voltou a estar ativo. Foi cobrada apenas a mensalidade deste mês.`);
      await Promise.all([refreshList(), highlightMember(outcome.memberId, false)]);
      return;
    }
    setNotice(savedMessage(mode, "created", outcome.fullName));
    await Promise.all([refreshList(1), highlightMember(outcome.memberId, true)]);
  }

  async function onAnonymised(fullName: string) {
    setAnonymise(null);
    setNotice(`«${fullName}» foi anonimizado.`);
    if (detailId) await reloadDrawer(detailId);
    await refreshList(page);
  }

  async function onPermanentDeleted(fullName: string) {
    setPermanentDelete(null);
    closeDetail();
    setNotice(savedMessage(mode, "permanentlyDeleted", fullName));
    const nextPage = pageAfterRemoval(page, items.length - 1);
    await refreshList(nextPage);
  }

  async function archiveMember(m: MemberListItem) {
    if (
      !(await confirmDanger({
        text: `Arquivar ou remover «${m.fullName}»? Se houver histórico financeiro, o estado passará a «Saiu».`,
        confirmText: "Arquivar",
      }))
    ) {
      return;
    }
    setBusy(true);
    setMsg("");
    setNotice("");
    try {
      const response = await adminFetch<unknown>(`/api/admin/members/${m.id}`, {
        method: "DELETE",
      });
      const outcome = removalOutcome(response);
      if (detailId === m.id) closeDetail();
      if (pinned?.row.id === m.id) setPinned(null);
      setNotice(savedMessage(mode, outcome, m.fullName));
      const rowsLeft = outcome === "deleted" ? items.filter((r) => r.id !== m.id).length : items.length;
      await refreshList(pageAfterRemoval(page, rowsLeft));
    } catch (err) {
      showError(err instanceof Error ? err.message : "Erro.");
    } finally {
      setBusy(false);
    }
  }

  async function runGenerate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const periodError = generatePeriodError(genPeriod);
    if (memberErrors.show(periodError ? { genPeriod: periodError } : {}, formEl)) return;
    setBusy(true);
    setGenResult("");
    try {
      const result = await adminFetch<GenerateResult>("/api/admin/charges/generate", {
        method: "POST",
        body: JSON.stringify({ period: genPeriod.trim(), kind: planKind }),
      });
      setGenResult(
        `Período ${result.period}: ${plural(result.created, "criada", "criadas")}, ${plural(result.skipped, "ignorada", "ignoradas")} (já existentes ou sem plano compatível).`,
      );
      await loadMembers();
      if (detailId) await reloadDrawer(detailId);
    } catch (err) {
      setGenResult(err instanceof Error ? err.message : "Erro ao gerar.");
    } finally {
      setBusy(false);
    }
  }

  async function onExport(format: "csv" | "pdf") {
    setBusy(true);
    setMsg("");
    try {
      const { truncated } = await adminDownload(
        memberExportPath({
          format,
          type: listType,
          status: statusFilter,
          planId: planFilter,
          search,
          period,
          paymentStatus: paymentFilter,
        }),
        memberExportFallbackName(listType, paymentFilter, period, format),
      );
      const warn = exportTruncatedMessage(truncated);
      setNotice(warn ?? `Exportação ${format.toUpperCase()} descarregada.`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro na exportação.");
    } finally {
      setBusy(false);
    }
  }

  const genLabel = "Gerar quotas do período";
  const genHint = "YYYY-MM para planos mensais ou YYYY para anuais";

  return {
    ...list,
    ...drawer,
    ...form,
    mode,
    title,
    subtitle,
    paymentsEnabled,
    membershipEnabled,
    emailRemindersEnabled,
    withPlans,
    trainingPlans,
    canPermanentDelete,
    permanentDelete,
    setPermanentDelete,
    anonymise,
    setAnonymise,
    newAthleteOpen,
    setNewAthleteOpen,
    importAthletesOpen,
    setImportAthletesOpen,
    notify,
    setNotify,
    canNotify,
    busy,
    msg,
    notice,
    setNotice,
    memberErrors,
    genOpen,
    setGenOpen,
    genPeriod,
    setGenPeriod,
    genResult,
    onNewAthleteDone,
    onAnonymised,
    onPermanentDeleted,
    archiveMember,
    runGenerate,
    onExport,
    genLabel,
    genHint,
  };
}

export type MembersGridState = ReturnType<typeof useMembersGrid>;
