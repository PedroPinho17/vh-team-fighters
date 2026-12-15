"use client";

import { shouldHandleRowDoubleClick } from "@/lib/admin-row-dblclick";
import type { AthleteGraduationRow } from "@/lib/graduacoes-admin";
import { ResponsiveTable, type ResponsiveColumn } from "@/components/admin/responsive-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SELECT_CLASS } from "./utils";
import { RankPill } from "./rank-pill";
import type { GraduacoesState } from "./use-graduacoes-admin";

/** «Atletas»: current rank of each athlete. */
export function AthletesTab({ screen }: { screen: GraduacoesState }) {
  const { ranks, athletes, search, setSearch, rankFilter, setRankFilter, openEdit, togglePublic } = screen;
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
    <>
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
    </>
  );
}
