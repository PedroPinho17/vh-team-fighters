"use client";

import { AdminListBody } from "@/components/admin/admin-list-body";
import { Button } from "@/components/ui/button";
import type { DefinicoesPagamentosState } from "./use-definicoes-pagamentos";

/** «Modalidades e grupos» and the monthly fees check. */
export function ModalitiesSection({ screen }: { screen: DefinicoesPagamentosState }) {
  const {
    modalitiesLoadError,
    groups,
    modalities,
    modalityBusy,
    busy,
    ensureResult,
    activeGroups,
    modalitiesWithoutGroup,
    runEnsureMonthly,
    setModalityGroup,
  } = screen;
  return (
    <>
      <div className="space-y-4 border border-line bg-panel p-5 text-cream">
        <h2 className="font-semibold">Modalidades e grupos</h2>
        {modalitiesLoadError && (
          <p className="text-sm text-amber-200/90" role="alert">
            {modalitiesLoadError} Podes guardar regras e grupos; associa as modalidades quando a lista
            voltar a carregar.
          </p>
        )}
        {modalitiesWithoutGroup.length > 0 && (
          <p className="text-sm text-amber-200/90">
            {modalitiesWithoutGroup.length === 1
              ? `A modalidade «${modalitiesWithoutGroup[0]?.name}» não tem grupo de preços — as mensalidades automáticas podem ficar incompletas.`
              : `${modalitiesWithoutGroup.length} modalidades sem grupo de preços — as mensalidades automáticas podem ficar incompletas.`}
          </p>
        )}
        <AdminListBody
          loading={false}
          empty={!modalities.length}
          emptyTitle="Sem modalidades registadas."
          skeletonRows={3}
          skeletonCols={2}
        >
        <ul className="space-y-3">
          {modalities.map((m) => (
            <li
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-ink p-3"
            >
              <span className="font-medium">{m.name}</span>
              <select
                className="h-11 min-w-[12rem] rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 sm:pointer-fine:h-9"
                value={m.priceGroupId ?? ""}
                disabled={modalityBusy === m.id}
                onChange={(e) =>
                  void setModalityGroup(m.id, e.target.value ? e.target.value : null)
                }
              >
                <option value="">— Sem grupo —</option>
                {activeGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
                {m.priceGroupId &&
                  !activeGroups.some((g) => g.id === m.priceGroupId) &&
                  groups
                    .filter((g) => g.id === m.priceGroupId)
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} (inativo)
                      </option>
                    ))}
              </select>
            </li>
          ))}
        </ul>
        </AdminListBody>
      </div>

      <div className="space-y-3 border border-line bg-panel p-5 text-cream">
        <h2 className="font-semibold">Mensalidades</h2>
        <p className="text-sm text-muted">
          Cria cobranças mensais em falta para atletas ativos (fluxo automático).
        </p>
        <Button type="button" variant="secondary" disabled={busy} onClick={() => void runEnsureMonthly()}>
          Verificar mensalidades em falta
        </Button>
        {ensureResult && <p className="text-sm text-cream/85">{ensureResult}</p>}
      </div>
    </>
  );
}
