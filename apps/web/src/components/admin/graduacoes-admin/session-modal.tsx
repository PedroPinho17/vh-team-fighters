"use client";

import { rankDisplayName, selectAllMemberIds } from "@/lib/graduacoes-admin";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { SelectAllNone } from "@/components/admin/select-all-none";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { GraduacoesState } from "./use-graduacoes-admin";

/** «Nova convocatória». */
export function SessionModal({ screen }: { screen: GraduacoesState }) {
  const {
    saving,
    athletes,
    sessionModalOpen,
    setSessionModalOpen,
    sessionForm,
    setSessionForm,
    createSession,
  } = screen;
  if (!sessionModalOpen) return null;
  return (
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
  );
}
