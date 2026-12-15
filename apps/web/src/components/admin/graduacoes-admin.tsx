"use client";

import { AdminListBody } from "@/components/admin/admin-list-body";
import { AthleteEditModal } from "./graduacoes-admin/athlete-edit-modal";
import { AthletesTab } from "./graduacoes-admin/athletes-tab";
import { GraduacoesHeader } from "./graduacoes-admin/graduacoes-header";
import { NotifyModal } from "./graduacoes-admin/notify-modal";
import { RankModal } from "./graduacoes-admin/rank-modal";
import { ResultsModal } from "./graduacoes-admin/results-modal";
import { ScalesTab } from "./graduacoes-admin/scales-tab";
import { SessionModal } from "./graduacoes-admin/session-modal";
import { SessionsTab } from "./graduacoes-admin/sessions-tab";
import { useGraduacoesAdmin } from "./graduacoes-admin/use-graduacoes-admin";

/** Graduações. The state lives in useGraduacoesAdmin; each part is in ./graduacoes-admin. */
export function GraduacoesAdmin() {
  const screen = useGraduacoesAdmin();
  const { modalityId, loading, tab } = screen;

  return (
    <div className="space-y-6">
      <GraduacoesHeader screen={screen} />

      {!modalityId ? (
        <p className="text-sm text-muted">Cria primeiro uma modalidade para gerir graduações.</p>
      ) : (
        <AdminListBody
          loading={loading}
          empty={false}
          emptyTitle="Sem dados"
        >
          {tab === "atletas" && <AthletesTab screen={screen} />}

          {tab === "convocatorias" && <SessionsTab screen={screen} />}

          {tab === "escalas" && <ScalesTab screen={screen} />}
        </AdminListBody>
      )}

      <AthleteEditModal screen={screen} />
      <SessionModal screen={screen} />
      <NotifyModal screen={screen} />
      <ResultsModal screen={screen} />
      <RankModal screen={screen} />
    </div>
  );
}
