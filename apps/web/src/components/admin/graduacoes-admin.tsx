"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_BELT_PRESET, isHexColor } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { shouldHandleRowDoubleClick } from "@/lib/admin-row-dblclick";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import {
  defaultNotifyCopy,
  eurosToCents,
  formatExamPrice,
  GRADUACOES_TABS,
  OUTCOME_LABEL,
  promotionBannerText,
  rankDisplayName,
  selectAllMemberIds,
  SESSION_STATUS_LABEL,
  type AthleteGraduationRow,
  type GraduacoesTab,
  type RankRef,
  type SessionListRow,
} from "@/lib/graduacoes-admin";
import { publishSite, useAdminSave } from "@/hooks/use-admin-save";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { useAdminToast } from "@/components/admin/admin-toast";
import { ResponsiveTable, type ResponsiveColumn } from "@/components/admin/responsive-table";
import { SelectAllNone } from "@/components/admin/select-all-none";
import { Button } from "@/components/ui/button";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type ModalityOption = { id: string; name: string };

type HistoryItem = {
  sessionId: string;
  sessionTitle: string;
  examDate: string | null;
  outcome: keyof typeof OUTCOME_LABEL;
  awardedRank: RankRef | null;
};

type SessionDetail = SessionListRow & {
  notes: string | null;
  notificationId: string | null;
  candidates: Array<{
    memberId: string;
    memberName: string;
    startingRank: RankRef | null;
    targetRank: RankRef | null;
    outcome: keyof typeof OUTCOME_LABEL;
    awardedRank: RankRef | null;
    notes: string | null;
  }>;
};

type NotifyResult = {
  emailCount: number;
  whatsappCount: number;
  skippedCount: number;
  recipients: Array<{ memberId: string; fullName: string; whatsappLink?: string | null }>;
};

type ResultsPayload = {
  passedCount: number;
  failedCount: number;
  absentCount: number;
  pendingCount: number;
  promotedMembers: Array<{
    memberId: string;
    memberName: string;
    newRankName: string;
    colorHex: string;
  }>;
  warnings?: string[];
};

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

function RankPill({ rank }: { rank: RankRef | null }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-cream">
      <span
        className="inline-block size-3 rounded-full border border-line"
        style={{ backgroundColor: rank?.colorHex ?? "#F8FAFC" }}
        aria-hidden
      />
      {rankDisplayName(rank)}
    </span>
  );
}

export function GraduacoesAdmin() {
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

  const [editAthlete, setEditAthlete] = useState<AthleteGraduationRow | null>(null);
  const [editForm, setEditForm] = useState({
    currentRankId: "" as string,
    promotedAt: "",
    showOnPublicPage: false,
    notes: "",
  });
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);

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
  const [resultsForm, setResultsForm] = useState<
    Array<{
      memberId: string;
      outcome: "PENDING" | "PASSED" | "FAILED" | "ABSENT";
      awardedRankId: string;
      notes: string;
    }>
  >([]);
  const [finalize, setFinalize] = useState(false);
  const [resultsBanner, setResultsBanner] = useState<string | null>(null);

  const [rankModal, setRankModal] = useState<"create" | RankRef | null>(null);
  const [rankForm, setRankForm] = useState({ name: "", colorHex: "#F8FAFC" });
  const [rankErrors, setRankErrors] = useState<Record<string, string>>({});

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
    const params = new URLSearchParams({ modalityId: id });
    if (q.trim()) params.set("search", q.trim());
    if (rankId === "none") params.set("rankId", "none");
    else if (rankId !== "all") params.set("rankId", rankId);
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
    setResultsForm(
      detail.candidates.map((c) => ({
        memberId: c.memberId,
        outcome: c.outcome === "PENDING" ? "PENDING" : c.outcome,
        awardedRankId: c.awardedRank?.id ?? c.targetRank?.id ?? "",
        notes: c.notes ?? "",
      })),
    );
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
            results: resultsForm.map((r) => ({
              memberId: r.memberId,
              outcome: r.outcome,
              awardedRankId: r.outcome === "PASSED" ? r.awardedRankId || null : null,
              notes: r.notes.trim() || null,
            })),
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
    const errors: Record<string, string> = {};
    if (!rankForm.name.trim()) errors.name = "Indica o nome do nível.";
    if (!isHexColor(rankForm.colorHex)) errors.colorHex = "Usa um código de cor com 6 dígitos.";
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
    const ordered = [...ranks].sort((a, b) => a.sortOrder - b.sortOrder);
    const index = ordered.findIndex((r) => r.id === rank.id);
    const swap = ordered[index + direction];
    if (!swap) return;
    ordered[index] = swap;
    ordered[index + direction] = rank;
    await run(
      () =>
        adminFetch("/api/admin/graduations/ranks/reorder", {
          method: "PUT",
          body: JSON.stringify({
            modalityId,
            orderedIds: ordered.map((r) => r.id),
          }),
        }),
      { tags: ADMIN_AREA_TAGS.graduacoes },
    );
    await refresh();
  }

  const athleteColumns: ResponsiveColumn<AthleteGraduationRow>[] = [
    {
      key: "name",
      header: "Atleta",
      card: "title",
      cell: (row) => <span className="font-medium text-cream">{row.fullName}</span>,
    },
    {
      key: "rank",
      header: "Graduação",
      cell: (row) => <RankPill rank={row.currentRank} />,
    },
    {
      key: "promoted",
      header: "Promovido em",
      cell: (row) => <span className="text-muted">{row.promotedAt || "—"}</span>,
    },
    {
      key: "public",
      header: "Visível no site",
      cell: (row) => (
        <label
          className="inline-flex items-center gap-2 text-sm text-cream"
          title={
            row.publicationConsent === false
              ? "Falta a autorização de publicação (ficha do atleta, separador «Privacidade»)"
              : "Mostrar na página pública (apenas com consentimento do atleta ou encarregado)"
          }
        >
          <input
            type="checkbox"
            checked={row.showOnPublicPage}
            onChange={(e) => void togglePublic(row, e.target.checked)}
            disabled={
              !row.currentRank || (row.publicationConsent === false && !row.showOnPublicPage)
            }
          />
          {row.publicationConsent === false && !row.showOnPublicPage ? "Sem autorização" : "Visível no site"}
        </label>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl tracking-wide text-cream">Graduações</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Escalas de cintos por modalidade, graduação atual dos atletas e convocatórias de exame.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-[220px] flex-1">
          <FieldLabel htmlFor="grad-modality">Modalidade</FieldLabel>
          <select
            id="grad-modality"
            className={SELECT_CLASS}
            value={modalityId}
            onChange={(e) => setModalityId(e.target.value)}
          >
            {modalities.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Secções de graduações"
        className="flex flex-wrap gap-2 border-b border-line pb-2"
      >
        {GRADUACOES_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={cn(
              "rounded-md px-3 py-2 text-sm",
              tab === item.id ? "bg-accent text-white" : "bg-panel text-cream hover:bg-panel/80",
            )}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {!modalityId ? (
        <p className="text-sm text-muted">Cria primeiro uma modalidade para gerir graduações.</p>
      ) : (
        <AdminListBody
          loading={loading}
          empty={false}
          emptyTitle="Sem dados"
        >
          {tab === "atletas" && (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row">
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Procurar atleta"
                  aria-label="Procurar atleta"
                />
                <select
                  className={SELECT_CLASS}
                  value={rankFilter}
                  onChange={(e) => setRankFilter(e.target.value)}
                  aria-label="Filtrar por graduação"
                >
                  <option value="all">Todos</option>
                  <option value="none">Sem graduação</option>
                  {ranks.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <ResponsiveTable
                label="Atletas e graduações"
                rows={athletes}
                columns={athleteColumns}
                rowKey={(row) => row.memberId}
                empty={<p className="text-sm text-muted">Nenhum atleta ativo nesta modalidade.</p>}
                actions={(row) => (
                  <Button type="button" variant="secondary" size="sm" onClick={() => void openEdit(row)}>
                    Editar
                  </Button>
                )}
                rowProps={(row) => ({
                  onDoubleClick: (event) => {
                    if (shouldHandleRowDoubleClick(event)) void openEdit(row);
                  },
                })}
              />
            </div>
          )}

          {tab === "convocatorias" && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <Button type="button" onClick={openNewSession}>
                  Nova convocatória
                </Button>
              </div>
              {sessions.length === 0 ? (
                <p className="text-sm text-muted">Ainda não há convocatórias nesta modalidade.</p>
              ) : (
                <ul className="space-y-3">
                  {sessions.map((session) => (
                    <li
                      key={session.id}
                      className="flex flex-col gap-3 rounded-md border border-line bg-panel p-4 md:flex-row md:items-center md:justify-between"
                    >
                      <div>
                        <p className="font-medium text-cream">{session.title}</p>
                        <p className="mt-1 text-sm text-muted">
                          {session.examDate}
                          {session.examTime ? ` · ${session.examTime}` : ""} ·{" "}
                          {formatExamPrice(session.priceCents)} ·{" "}
                          <span className="text-cream">{SESSION_STATUS_LABEL[session.status]}</span>
                        </p>
                        <p className="mt-1 text-xs text-muted">
                          {session.candidateCounts.total} convocados · {session.candidateCounts.passed}{" "}
                          passaram · {session.candidateCounts.failed} não passaram ·{" "}
                          {session.candidateCounts.absent} faltaram · {session.candidateCounts.pending}{" "}
                          por decidir
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {session.status !== "COMPLETED" && (
                          <>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => openNotify(session)}
                            >
                              Notificar convocados
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => void openResults(session.id)}
                            >
                              Registar resultados
                            </Button>
                          </>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {resultsBanner && (
                <div
                  className="rounded-md border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-cream"
                  role="status"
                >
                  {resultsBanner}
                </div>
              )}
            </div>
          )}

          {tab === "escalas" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => openRankModal()}>
                  Adicionar nível
                </Button>
                {ranks.length === 0 && (
                  <Button type="button" variant="secondary" onClick={() => void applyPreset()}>
                    Criar escala padrão
                  </Button>
                )}
              </div>
              {ranks.length === 0 ? (
                <p className="text-sm text-muted">
                  Esta modalidade ainda não tem escala. Podes criar a escala padrão de uma vez ou
                  adicionar níveis à mão.
                </p>
              ) : (
                <ul className="space-y-2">
                  {ranks.map((rank, index) => (
                    <li
                      key={rank.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-panel px-3 py-2"
                    >
                      <RankPill rank={rank} />
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={index === 0}
                          onClick={() => void moveRank(rank, -1)}
                        >
                          Subir
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={index === ranks.length - 1}
                          onClick={() => void moveRank(rank, 1)}
                        >
                          Descer
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => openRankModal(rank)}
                        >
                          Editar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => void deleteRank(rank)}
                        >
                          Apagar
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </AdminListBody>
      )}

      {editAthlete && (
        <AdminModal title={`Editar — ${editAthlete.fullName}`} onClose={() => setEditAthlete(null)} size="md">
          <div className="space-y-4">
            <div>
              <FieldLabel htmlFor="edit-rank">Graduação</FieldLabel>
              <select
                id="edit-rank"
                className={SELECT_CLASS}
                value={editForm.currentRankId}
                onChange={(e) => setEditForm((f) => ({ ...f, currentRankId: e.target.value }))}
              >
                <option value="">Sem graduação</option>
                {ranks.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="edit-promoted">Data de promoção</FieldLabel>
              <Input
                id="edit-promoted"
                type="date"
                value={editForm.promotedAt}
                onChange={(e) => setEditForm((f) => ({ ...f, promotedAt: e.target.value }))}
              />
            </div>
            <label className="flex items-start gap-2 text-sm text-cream">
              <input
                type="checkbox"
                className="mt-1"
                checked={editForm.showOnPublicPage}
                disabled={editAthlete?.publicationConsent === false && !editForm.showOnPublicPage}
                aria-describedby="grad-public-hint"
                onChange={(e) => setEditForm((f) => ({ ...f, showOnPublicPage: e.target.checked }))}
              />
              <span>
                Mostrar na página pública (apenas com consentimento do atleta ou encarregado)
                <span id="grad-public-hint" className="mt-1 block text-xs text-muted">
                  {editAthlete?.publicationConsent === false
                    ? "Ainda não há autorização registada. Regista-a na ficha do atleta, separador «Privacidade»."
                    : "Sem dados de contacto no site."}
                </span>
              </span>
            </label>
            <div>
              <FieldLabel htmlFor="edit-notes">Notas</FieldLabel>
              <Textarea
                id="edit-notes"
                value={editForm.notes}
                onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                rows={3}
              />
            </div>
            <button
              type="button"
              className="text-sm text-accent-bright underline"
              onClick={() => setHistoryOpen((v) => !v)}
            >
              {historyOpen ? "Esconder histórico" : "Ver histórico de graduações"}
            </button>
            {historyOpen && (
              <ul className="space-y-2 rounded-md border border-line p-3 text-sm text-muted">
                {history.length === 0 ? (
                  <li>Sem histórico nesta modalidade.</li>
                ) : (
                  history.map((item) => (
                    <li key={`${item.sessionId}-${item.examDate}`}>
                      {item.examDate} · {item.sessionTitle} · {OUTCOME_LABEL[item.outcome]}
                      {item.awardedRank ? ` → ${item.awardedRank.name}` : ""}
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>
          <ModalActions>
            <Button type="button" variant="secondary" onClick={() => setEditAthlete(null)}>
              Cancelar
            </Button>
            <Button type="button" disabled={saving} onClick={() => void saveAthlete()}>
              Guardar
            </Button>
          </ModalActions>
        </AdminModal>
      )}

      {sessionModalOpen && (
        <AdminModal title="Nova convocatória" onClose={() => setSessionModalOpen(false)} size="lg">
          <div className="space-y-4">
            <div>
              <FieldLabel htmlFor="session-title">Título</FieldLabel>
              <Input
                id="session-title"
                value={sessionForm.title}
                onChange={(e) => setSessionForm((f) => ({ ...f, title: e.target.value }))}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="session-date">Data do exame</FieldLabel>
                <Input
                  id="session-date"
                  type="date"
                  value={sessionForm.examDate}
                  onChange={(e) => setSessionForm((f) => ({ ...f, examDate: e.target.value }))}
                />
              </div>
              <div>
                <FieldLabel htmlFor="session-time">Hora (opcional)</FieldLabel>
                <Input
                  id="session-time"
                  value={sessionForm.examTime}
                  onChange={(e) => setSessionForm((f) => ({ ...f, examTime: e.target.value }))}
                  placeholder="10:00"
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="session-location">Local (opcional)</FieldLabel>
              <Input
                id="session-location"
                value={sessionForm.location}
                onChange={(e) => setSessionForm((f) => ({ ...f, location: e.target.value }))}
              />
            </div>
            <div>
              <FieldLabel htmlFor="session-price">Preço em euros (0 = gratuito)</FieldLabel>
              <Input
                id="session-price"
                value={sessionForm.priceEuros}
                onChange={(e) => setSessionForm((f) => ({ ...f, priceEuros: e.target.value }))}
              />
            </div>
            <div>
              <FieldLabel htmlFor="session-notes">Notas</FieldLabel>
              <Textarea
                id="session-notes"
                value={sessionForm.notes}
                onChange={(e) => setSessionForm((f) => ({ ...f, notes: e.target.value }))}
                rows={2}
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <FieldLabel>Atletas convocados</FieldLabel>
                <SelectAllNone
                  noun="atletas"
                  gender="m"
                  allSelected={
                    athletes.length > 0 &&
                    athletes.every((a) => sessionForm.memberIds.includes(a.memberId))
                  }
                  noneSelected={sessionForm.memberIds.length === 0}
                  onSelectAll={() =>
                    setSessionForm((f) => ({ ...f, memberIds: selectAllMemberIds(athletes) }))
                  }
                  onSelectNone={() => setSessionForm((f) => ({ ...f, memberIds: [] }))}
                />
              </div>
              <ul className="max-h-56 space-y-2 overflow-y-auto rounded-md border border-line p-3">
                {athletes.map((athlete) => {
                  const checked = sessionForm.memberIds.includes(athlete.memberId);
                  return (
                    <li key={athlete.memberId}>
                      <label className="flex cursor-pointer items-start gap-2 text-sm text-cream">
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={checked}
                          onChange={(e) =>
                            setSessionForm((f) => ({
                              ...f,
                              memberIds: e.target.checked
                                ? [...f.memberIds, athlete.memberId]
                                : f.memberIds.filter((id) => id !== athlete.memberId),
                            }))
                          }
                        />
                        <span>
                          {athlete.fullName}
                          <span className="mt-0.5 block text-xs text-muted">
                            {rankDisplayName(athlete.currentRank)} →{" "}
                            {rankDisplayName(athlete.nextRank)}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
          <ModalActions>
            <Button type="button" variant="secondary" onClick={() => setSessionModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" disabled={saving} onClick={() => void createSession()}>
              Criar
            </Button>
          </ModalActions>
        </AdminModal>
      )}

      {notifySession && (
        <AdminModal title="Notificar convocados" onClose={() => setNotifySession(null)} size="lg">
          <div className="space-y-4">
            <div>
              <FieldLabel htmlFor="notify-channel">Canal</FieldLabel>
              <select
                id="notify-channel"
                className={SELECT_CLASS}
                value={notifyForm.channel}
                onChange={(e) =>
                  setNotifyForm((f) => ({
                    ...f,
                    channel: e.target.value as typeof f.channel,
                  }))
                }
              >
                <option value="EMAIL">Email</option>
                <option value="WHATSAPP">WhatsApp</option>
                <option value="EMAIL_AND_WHATSAPP">Email e WhatsApp</option>
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="notify-subject">Assunto</FieldLabel>
              <Input
                id="notify-subject"
                value={notifyForm.subject}
                onChange={(e) => setNotifyForm((f) => ({ ...f, subject: e.target.value }))}
              />
            </div>
            <div>
              <FieldLabel htmlFor="notify-message">Mensagem</FieldLabel>
              <Textarea
                id="notify-message"
                value={notifyForm.message}
                onChange={(e) => setNotifyForm((f) => ({ ...f, message: e.target.value }))}
                rows={8}
              />
            </div>
            {notifyResult && (
              <div className="rounded-md border border-line p-3 text-sm text-cream" role="status">
                <p>
                  Enviados: {notifyResult.emailCount} email · {notifyResult.whatsappCount} WhatsApp ·{" "}
                  {notifyResult.skippedCount} ignorados
                </p>
                {notifyResult.recipients.some((r) => r.whatsappLink) && (
                  <ul className="mt-2 space-y-1">
                    {notifyResult.recipients
                      .filter((r) => r.whatsappLink)
                      .map((r) => (
                        <li key={r.memberId}>
                          <a
                            href={r.whatsappLink!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-accent-bright underline"
                          >
                            Abrir WhatsApp — {r.fullName}
                          </a>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            )}
          </div>
          <ModalActions>
            <Button type="button" variant="secondary" onClick={() => setNotifySession(null)}>
              Fechar
            </Button>
            {!notifyResult && (
              <Button type="button" onClick={() => void sendNotify()}>
                Enviar
              </Button>
            )}
          </ModalActions>
        </AdminModal>
      )}

      {resultsSession && (
        <AdminModal
          title={`Resultados — ${resultsSession.title}`}
          onClose={() => setResultsSession(null)}
          size="lg"
        >
          <div className="space-y-4">
            <ul className="space-y-3">
              {resultsSession.candidates.map((candidate) => {
                const form = resultsForm.find((r) => r.memberId === candidate.memberId);
                if (!form) return null;
                return (
                  <li key={candidate.memberId} className="rounded-md border border-line p-3">
                    <p className="font-medium text-cream">{candidate.memberName}</p>
                    <p className="mt-1 text-xs text-muted">
                      {rankDisplayName(candidate.startingRank)} →{" "}
                      {rankDisplayName(candidate.targetRank)}
                    </p>
                    <div
                      className="mt-3 flex flex-wrap gap-2"
                      role="group"
                      aria-label={`Resultado de ${candidate.memberName}`}
                    >
                      {(
                        [
                          ["PASSED", OUTCOME_LABEL.PASSED],
                          ["FAILED", OUTCOME_LABEL.FAILED],
                          ["ABSENT", OUTCOME_LABEL.ABSENT],
                        ] as const
                      ).map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          className={cn(
                            "rounded-md px-3 py-1.5 text-sm",
                            form.outcome === value ? "bg-accent text-white" : "bg-field text-cream",
                          )}
                          onClick={() =>
                            setResultsForm((rows) =>
                              rows.map((r) =>
                                r.memberId === candidate.memberId ? { ...r, outcome: value } : r,
                              ),
                            )
                          }
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {form.outcome === "PASSED" && (
                      <div className="mt-3">
                        <FieldLabel htmlFor={`award-${candidate.memberId}`}>Nível atribuído</FieldLabel>
                        <select
                          id={`award-${candidate.memberId}`}
                          className={SELECT_CLASS}
                          value={form.awardedRankId}
                          onChange={(e) =>
                            setResultsForm((rows) =>
                              rows.map((r) =>
                                r.memberId === candidate.memberId
                                  ? { ...r, awardedRankId: e.target.value }
                                  : r,
                              ),
                            )
                          }
                        >
                          {ranks.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <label className="flex items-center gap-2 text-sm text-cream">
              <input
                type="checkbox"
                checked={finalize}
                onChange={(e) => setFinalize(e.target.checked)}
              />
              Concluir convocatória
            </label>
          </div>
          <ModalActions>
            <Button type="button" variant="secondary" onClick={() => setResultsSession(null)}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => void saveResults()}>
              Guardar resultados
            </Button>
          </ModalActions>
        </AdminModal>
      )}

      {rankModal && (
        <AdminModal
          title={rankModal === "create" ? "Adicionar nível" : "Editar nível"}
          onClose={() => setRankModal(null)}
          size="md"
        >
          <div className="space-y-4">
            <div>
              <FieldLabel htmlFor="rank-name">Nome</FieldLabel>
              <Input
                id="rank-name"
                value={rankForm.name}
                onChange={(e) => setRankForm((f) => ({ ...f, name: e.target.value }))}
                aria-invalid={Boolean(rankErrors.name)}
              />
              <FieldError id="rank-name-err">{rankErrors.name}</FieldError>
            </div>
            <div>
              <FieldLabel>Cores sugeridas</FieldLabel>
              <div className="mt-2 flex flex-wrap gap-2">
                {DEFAULT_BELT_PRESET.map((preset) => (
                  <button
                    key={preset.colorHex}
                    type="button"
                    title={preset.name}
                    className={cn(
                      "size-8 rounded-full border",
                      rankForm.colorHex === preset.colorHex
                        ? "border-accent ring-2 ring-accent"
                        : "border-line",
                    )}
                    style={{ backgroundColor: preset.colorHex }}
                    onClick={() =>
                      setRankForm((f) => ({
                        ...f,
                        colorHex: preset.colorHex,
                        name: f.name || preset.name,
                      }))
                    }
                  />
                ))}
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="rank-color">Código de cor</FieldLabel>
              <Input
                id="rank-color"
                value={rankForm.colorHex}
                onChange={(e) => setRankForm((f) => ({ ...f, colorHex: e.target.value }))}
                aria-invalid={Boolean(rankErrors.colorHex)}
              />
              <FieldError id="rank-color-err">{rankErrors.colorHex}</FieldError>
            </div>
          </div>
          <ModalActions>
            <Button type="button" variant="secondary" onClick={() => setRankModal(null)}>
              Cancelar
            </Button>
            <Button type="button" disabled={saving} onClick={() => void saveRank()}>
              Guardar
            </Button>
          </ModalActions>
        </AdminModal>
      )}
    </div>
  );
}
