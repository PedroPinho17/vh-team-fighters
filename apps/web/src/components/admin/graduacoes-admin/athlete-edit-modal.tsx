"use client";

import { OUTCOME_LABEL } from "@/lib/graduacoes-admin";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SELECT_CLASS } from "./utils";
import type { GraduacoesState } from "./use-graduacoes-admin";

/** Edit an athlete's graduation. */
export function AthleteEditModal({ screen }: { screen: GraduacoesState }) {
  const {
    saving,
    ranks,
    editAthlete,
    setEditAthlete,
    editForm,
    setEditForm,
    history,
    historyOpen,
    setHistoryOpen,
    saveAthlete,
  } = screen;
  if (!editAthlete) return null;
  return (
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
  );
}
