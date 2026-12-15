"use client";

import { GRADUACOES_TABS } from "@/lib/graduacoes-admin";
import { FieldLabel } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { SELECT_CLASS } from "./utils";
import type { GraduacoesState } from "./use-graduacoes-admin";

/** Title, modality picker and the tabs. */
export function GraduacoesHeader({ screen }: { screen: GraduacoesState }) {
  const { modalities, modalityId, setModalityId, tab, setTab } = screen;
  return (
    <>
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
    </>
  );
}
