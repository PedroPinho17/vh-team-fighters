"use client";

import { OUTCOME_LABEL, rankDisplayName } from "@/lib/graduacoes-admin";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { SELECT_CLASS } from "./utils";
import type { GraduacoesState } from "./use-graduacoes-admin";

/** Results of an exam session. */
export function ResultsModal({ screen }: { screen: GraduacoesState }) {
  const {
    ranks,
    resultsSession,
    setResultsSession,
    resultsForm,
    setResultsForm,
    finalize,
    setFinalize,
    saveResults,
  } = screen;
  if (!resultsSession) return null;
  return (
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
  );
}
