"use client";

import { useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { confirm } from "@/lib/admin-dialog";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import {
  defaultNotifyCopy,
  eurosToCents,
  promotionBannerText,
  type SessionListRow,
} from "@/lib/graduacoes-admin";
import { publishSite } from "@/hooks/use-admin-save";
import type { SessionDetail, NotifyResult, ResultsPayload, ResultsRow } from "./types";
import { resultsFormFromSession, resultsRequestRows } from "./utils";
import type { GraduacoesData } from "./use-graduacoes-data";

/** Exam sessions: create, notify and record results. */
export function useGraduationSessions(base: GraduacoesData) {
  const { run, showError, showSuccess, modalityId, modalityName, refresh } = base;
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [sessionForm, setSessionForm] = useState({
    title: "",
    examDate: "",
    examTime: "",
    location: "",
    priceEuros: "0",
    notes: "",
    memberIds: [] as string[],
  });

  const [notifySession, setNotifySession] = useState<SessionListRow | null>(null);
  const [notifyForm, setNotifyForm] = useState({
    channel: "EMAIL" as "EMAIL" | "WHATSAPP" | "EMAIL_AND_WHATSAPP",
    subject: "",
    message: "",
  });
  const [notifyResult, setNotifyResult] = useState<NotifyResult | null>(null);

  const [resultsSession, setResultsSession] = useState<SessionDetail | null>(null);
  const [resultsForm, setResultsForm] = useState<ResultsRow[]>([]);
  const [finalize, setFinalize] = useState(false);
  const [resultsBanner, setResultsBanner] = useState<string | null>(null);

  function openNewSession() {
    setSessionForm({
      title: `Graduação ${modalityName}`,
      examDate: "",
      examTime: "",
      location: "",
      priceEuros: "0",
      notes: "",
      memberIds: [],
    });
    setSessionModalOpen(true);
  }

  async function createSession() {
    if (!sessionForm.title.trim() || !sessionForm.examDate || !sessionForm.memberIds.length) {
      showError("Preenche o título, a data e escolhe pelo menos um atleta.");
      return;
    }
    const ok = await run(
      () =>
        adminFetch("/api/admin/graduations/sessions", {
          method: "POST",
          body: JSON.stringify({
            modalityId,
            title: sessionForm.title.trim(),
            examDate: sessionForm.examDate,
            examTime: sessionForm.examTime.trim() || null,
            location: sessionForm.location.trim() || null,
            priceCents: eurosToCents(sessionForm.priceEuros),
            notes: sessionForm.notes.trim() || null,
            memberIds: sessionForm.memberIds,
          }),
        }),
      { tags: ADMIN_AREA_TAGS.graduacoes, message: "Convocatória criada." },
    );
    if (ok) {
      setSessionModalOpen(false);
      await refresh();
    }
  }

  function openNotify(session: SessionListRow) {
    const copy = defaultNotifyCopy({
      modalityName,
      examDate: session.examDate,
      examTime: session.examTime,
      location: session.location,
      priceCents: session.priceCents,
    });
    setNotifySession(session);
    setNotifyForm({ channel: "EMAIL", subject: copy.subject, message: copy.message });
    setNotifyResult(null);
  }

  async function sendNotify() {
    if (!notifySession) return;
    if (!(await confirm({ text: "Enviar a convocatória aos atletas selecionados?" }))) return;
    try {
      const result = await adminFetch<{ notification: NotifyResult }>(
        `/api/admin/graduations/sessions/${notifySession.id}/notify`,
        { method: "POST", body: JSON.stringify(notifyForm) },
      );
      setNotifyResult(result.notification);
      await publishSite(ADMIN_AREA_TAGS.graduacoes);
      await refresh();
      showSuccess("Convocatória notificada.");
    } catch (err) {
      showError(err instanceof Error ? err.message : "Falha ao notificar.");
    }
  }

  async function openResults(sessionId: string) {
    const detail = await adminFetch<SessionDetail>(`/api/admin/graduations/sessions/${sessionId}`);
    setResultsSession(detail);
    setFinalize(false);
    setResultsBanner(null);
    setResultsForm(resultsFormFromSession(detail));
  }

  async function saveResults() {
    if (!resultsSession) return;
    if (!resultsForm.some((r) => r.outcome !== "PENDING")) {
      showError("Marca pelo menos um resultado.");
      return;
    }
    if (!(await confirm({ text: "Guardar os resultados desta convocatória?" }))) return;
    try {
      const payload = await adminFetch<ResultsPayload>(
        `/api/admin/graduations/sessions/${resultsSession.id}/results`,
        {
          method: "POST",
          body: JSON.stringify({
            finalize,
            results: resultsRequestRows(resultsForm),
          }),
        },
      );
      setResultsBanner(promotionBannerText(payload.promotedMembers, payload.warnings ?? []));
      await publishSite(ADMIN_AREA_TAGS.graduacoes);
      await refresh();
      if (finalize) setResultsSession(null);
    } catch (err) {
      showError(err instanceof Error ? err.message : "Falha ao guardar resultados.");
    }
  }

  return {
    sessionModalOpen,
    setSessionModalOpen,
    sessionForm,
    setSessionForm,
    notifySession,
    setNotifySession,
    notifyForm,
    setNotifyForm,
    notifyResult,
    setNotifyResult,
    resultsSession,
    setResultsSession,
    resultsForm,
    setResultsForm,
    finalize,
    setFinalize,
    resultsBanner,
    setResultsBanner,
    openNewSession,
    createSession,
    openNotify,
    sendNotify,
    openResults,
    saveResults,
  };
}
