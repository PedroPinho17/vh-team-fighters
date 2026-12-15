"use client";

import { Button } from "@/components/ui/button";
import { AdminDrawer } from "@/components/admin/admin-drawer";
import { MemberPrivacyPanel } from "@/components/admin/member-privacy-panel";
import type { MemberDetail } from "./types";
import type { MembersGridState } from "./use-members-grid";
import {
  MemberDetailRecentPayments,
  DetailMeta,
  DetailRegistration,
  HistoryTimeline,
} from "./member-detail-parts";
import { MemberDrawerCharges, MemberDrawerPayment } from "./member-drawer-billing";

/** Detail drawer: summary, full history and privacy. */
export function MemberDetailDrawer({ grid, detail }: { grid: MembersGridState; detail: MemberDetail }) {
  const {
    detailId,
    drawerError,
    overrideCharge,
    drawerTab,
    history,
    historyLoading,
    historyError,
    detailDebtCents,
    detailMissingPriceGroup,
    loadHistory,
    reloadDrawer,
    selectDrawerTab,
    closeDetail,
    changeRegistration,
    formOpen,
    openEdit,
    mode,
    canPermanentDelete,
    permanentDelete,
    setPermanentDelete,
    anonymise,
    setAnonymise,
    notify,
    setNotify,
    canNotify,
    busy,
    genOpen,
    archiveMember,
  } = grid;
  return (
    <AdminDrawer
      title={detail.fullName}
      onClose={closeDetail}
      active={!formOpen && !overrideCharge && !genOpen && !notify && !permanentDelete && !anonymise}
      footer={
        <>
          {canNotify && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setNotify({ preselected: [{ id: detail.id, fullName: detail.fullName }] })}
            >
              Enviar notificação
            </Button>
          )}
          {!detail.anonymisedAt && (
            <Button size="sm" variant="secondary" onClick={() => openEdit(detail)}>
              Editar
            </Button>
          )}
          {detail.status !== "LEFT" && (
            <Button size="sm" variant="destructive" onClick={() => archiveMember(detail)}>
              Arquivar
            </Button>
          )}
          {canPermanentDelete && detail.status === "LEFT" && (
            <Button
              size="sm"
              variant="destructive"
              onClick={() => setPermanentDelete({ id: detail.id, fullName: detail.fullName })}
            >
              Eliminar definitivamente
            </Button>
          )}
        </>
      }
    >
          {drawerError && (
            <p
              role="alert"
              className="rounded-md border border-red-400/40 bg-red-500/10 p-2 text-sm text-red-200"
            >
              {drawerError}
            </p>
          )}
          <div
            role="tablist"
            aria-label="Secções do registo"
            className="flex gap-1 rounded-md border border-line bg-ink p-1"
          >
            {(
              [
                ["summary", "Resumo"],
                ["history", "Histórico completo"],
                ["privacy", "Privacidade"],
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={drawerTab === tab}
                className={`min-h-11 flex-1 rounded px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition sm:pointer-fine:min-h-0 ${
                  drawerTab === tab
                    ? "bg-accent text-white"
                    : "text-muted hover:bg-white/5 hover:text-cream"
                }`}
                onClick={() => selectDrawerTab(tab)}
              >
                {label}
              </button>
            ))}
          </div>
          {drawerTab === "privacy" ? (
            <MemberPrivacyPanel
              key={`${detail.id}:${detail.publicationConsentAt ?? ""}`}
              member={detail}
              onChanged={() => reloadDrawer(detail.id)}
              onAnonymise={() => setAnonymise({ id: detail.id, fullName: detail.fullName })}
            />
          ) : drawerTab === "history" ? (
            <HistoryTimeline
              entries={history}
              loading={historyLoading}
              error={historyError}
              onRetry={() => detailId && void loadHistory(detailId)}
            />
          ) : (
          <>
          <DetailMeta
            detail={detail}
            mode={mode}
            debtCents={detailDebtCents}
            missingPriceGroup={detailMissingPriceGroup}
          />
          {detail.isAthlete && detail.registration && (
            <DetailRegistration
              registration={detail.registration}
              busy={busy}
              onMarkLegacy={() => changeRegistration("legacy")}
              onUndo={() => changeRegistration("undo")}
            />
          )}
          <MemberDrawerCharges grid={grid} />
          <MemberDrawerPayment grid={grid} />
          <MemberDetailRecentPayments recentPayments={detail.recentPayments} />
          </>
          )}
    </AdminDrawer>
  );
}
