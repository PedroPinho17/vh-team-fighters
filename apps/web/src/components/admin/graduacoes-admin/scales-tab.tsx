"use client";

import { Button } from "@/components/ui/button";
import { RankPill } from "./rank-pill";
import type { GraduacoesState } from "./use-graduacoes-admin";

/** «Escalas»: the belt scale of the modality. */
export function ScalesTab({ screen }: { screen: GraduacoesState }) {
  const { ranks, applyPreset, openRankModal, deleteRank, moveRank } = screen;
  return (
    <>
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
    </>
  );
}
