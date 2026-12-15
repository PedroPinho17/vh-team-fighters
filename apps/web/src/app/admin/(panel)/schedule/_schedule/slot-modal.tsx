"use client";

import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { SelectAllNone } from "@/components/admin/select-all-none";
import { allOptionsSelected, selectAllKeepingUnlisted } from "@/lib/bulk-select";
import { Input } from "@/components/ui/input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { TimeField } from "@/components/ui/time-field";
import { ORDER_FIELD_HINT } from "@/lib/next-list-order";
import { dayLabels } from "@/lib/utils";
import { WEEK_DAY_ORDER, type WeekDayCode } from "@/lib/schedule-week";
import { setWeekDays, toggleScheduleModalityId, toggleWeekDay, WEEKDAY_SHORTCUTS } from "@/lib/schedule-form";
import { SELECT_CLASS } from "./utils";
import type { ScheduleState } from "./use-schedule";

/** Create / edit a weekly slot. */
export function SlotModal({ screen }: { screen: ScheduleState }) {
  const {
    modalities,
    editingSlotId,
    slotForm,
    setSlotForm,
    slotFieldErrors,
    slotButton,
    overlapHint,
    closeSlotModal,
    setStart,
    setEnd,
    onSubmitSlot,
  } = screen;
  return (
    <AdminModal
      title={editingSlotId ? "Editar horário" : "Novo horário"}
      onClose={() => {
        void closeSlotModal();
      }}
      size="lg"
    >
      <form
        key={editingSlotId ?? "new-slot"}
        id="schedule-slot-form"
        onSubmit={onSubmitSlot}
        className="grid gap-3"
        noValidate
      >
        {editingSlotId ? (
          <>
            <FieldLabel htmlFor="schedule-day" required>
              Dia
            </FieldLabel>
            <select
              id="schedule-day"
              className={SELECT_CLASS}
              value={slotForm.day}
              onChange={(e) =>
                setSlotForm((f) => ({ ...f, day: e.target.value as WeekDayCode }))
              }
              required
            >
              {WEEK_DAY_ORDER.map((value) => (
                <option key={value} value={value}>
                  {dayLabels[value]}
                </option>
              ))}
            </select>
          </>
        ) : (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-cream">
              Dias<span className="text-accent-bright" aria-hidden>
                {" "}
                *
              </span>
              <span className="sr-only"> (obrigatório, pelo menos um)</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setSlotForm((f) => ({
                    ...f,
                    days: setWeekDays(WEEKDAY_SHORTCUTS.weekdays),
                  }))
                }
              >
                Segunda a sexta
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setSlotForm((f) => ({ ...f, days: setWeekDays(WEEKDAY_SHORTCUTS.all) }))
                }
              >
                Todos os dias
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setSlotForm((f) => ({ ...f, days: [] }))}
              >
                Limpar
              </Button>
            </div>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-describedby="schedule-days-err"
            >
              {WEEK_DAY_ORDER.map((day) => {
                const checked = slotForm.days.includes(day);
                return (
                  <label
                    key={day}
                    className={`flex min-h-11 cursor-pointer items-center gap-2 border px-3 py-1.5 text-sm sm:pointer-fine:min-h-0 ${
                      checked
                        ? "border-accent bg-accent/20 text-cream"
                        : "border-line-strong text-cream/75"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="accent-accent"
                      checked={checked}
                      onChange={() =>
                        setSlotForm((f) => ({
                          ...f,
                          days: setWeekDays(toggleWeekDay(f.days, day)),
                        }))
                      }
                    />
                    {dayLabels[day]}
                  </label>
                );
              })}
            </div>
            <FieldError id="schedule-days-err">{slotFieldErrors.days}</FieldError>
          </fieldset>
        )}

        <FieldLabel htmlFor="schedule-start" required>
          Início
        </FieldLabel>
        <TimeField
          id="schedule-start"
          value={slotForm.startTime}
          onChange={setStart}
          optional={false}
          required
          invalid={Boolean(slotFieldErrors.startTime)}
          aria-describedby={slotFieldErrors.startTime ? "schedule-start-err" : undefined}
        />
        <FieldError id="schedule-start-err">{slotFieldErrors.startTime}</FieldError>

        <FieldLabel htmlFor="schedule-end" required>
          Fim
        </FieldLabel>
        <TimeField
          id="schedule-end"
          value={slotForm.endTime}
          onChange={setEnd}
          optional={false}
          required
          invalid={Boolean(slotFieldErrors.endTime)}
          aria-describedby={
            slotFieldErrors.endTime
              ? "schedule-end-err schedule-end-hint"
              : "schedule-end-hint"
          }
        />
        <FieldError id="schedule-end-err">{slotFieldErrors.endTime}</FieldError>
        <FieldHint id="schedule-end-hint">
          Se deixares o fim em branco, sugerimos início + 1 h 30 (podes alterar).
        </FieldHint>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-cream">Modalidades</legend>
          {modalities.length > 0 ? (
            <SelectAllNone
              noun="modalidades"
              allSelected={allOptionsSelected(modalities, slotForm.modalityIds)}
              noneSelected={slotForm.modalityIds.length === 0}
              onSelectAll={() =>
                setSlotForm((f) => ({
                  ...f,
                  modalityIds: selectAllKeepingUnlisted(modalities, f.modalityIds),
                  modality: "",
                }))
              }
              onSelectNone={() => setSlotForm((f) => ({ ...f, modalityIds: [], modality: "" }))}
            />
          ) : null}
          <div className="flex flex-wrap gap-2">
            {modalities.map((m) => {
              const checked = slotForm.modalityIds.includes(m.id);
              return (
                <label
                  key={m.id}
                  className={`flex min-h-11 cursor-pointer items-center gap-2 border px-3 py-1.5 text-sm sm:pointer-fine:min-h-0 ${
                    checked
                      ? "border-accent bg-accent/20 text-cream"
                      : "border-line-strong text-cream/75"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="accent-accent"
                    checked={checked}
                    onChange={() =>
                      setSlotForm((f) => ({
                        ...f,
                        modalityIds: toggleScheduleModalityId(f.modalityIds, m.id),
                        modality: "",
                      }))
                    }
                  />
                  {m.name}
                </label>
              );
            })}
            {!modalities.length && (
              <p className="text-xs text-muted">Sem modalidades publicadas.</p>
            )}
          </div>
        </fieldset>

        {slotForm.modalityIds.length === 0 ? (
          <>
            <FieldLabel htmlFor="schedule-modality-name" required>
              Texto livre
            </FieldLabel>
            <Input
              id="schedule-modality-name"
              value={slotForm.modality}
              onChange={(e) => setSlotForm((f) => ({ ...f, modality: e.target.value }))}
              placeholder="Ex.: Treino livre"
              required
              aria-invalid={slotFieldErrors.modality ? true : undefined}
              aria-describedby={
                slotFieldErrors.modality
                  ? "schedule-modality-name-err schedule-modality-hint"
                  : "schedule-modality-hint"
              }
            />
            <FieldError id="schedule-modality-name-err">{slotFieldErrors.modality}</FieldError>
            <FieldHint id="schedule-modality-hint">
              Usa texto livre quando o horário não corresponde a uma modalidade do catálogo.
            </FieldHint>
          </>
        ) : null}

        {overlapHint ? (
          <p
            role="status"
            className="border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-100"
          >
            {overlapHint.join(" ")}
          </p>
        ) : null}

        <FieldLabel htmlFor="schedule-level">Nível</FieldLabel>
        <Input
          id="schedule-level"
          value={slotForm.level}
          onChange={(e) => setSlotForm((f) => ({ ...f, level: e.target.value }))}
        />
        <FieldLabel htmlFor="schedule-order">Ordem</FieldLabel>
        <Input
          id="schedule-order"
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          value={slotForm.sortOrder}
          onChange={(e) => setSlotForm((f) => ({ ...f, sortOrder: e.target.value }))}
          aria-describedby="schedule-order-hint"
        />
        <FieldHint id="schedule-order-hint">{ORDER_FIELD_HINT}</FieldHint>
        <label className="flex min-h-11 items-center gap-2 text-sm sm:pointer-fine:min-h-0">
          <input
            type="checkbox"
            checked={slotForm.published}
            onChange={(e) => setSlotForm((f) => ({ ...f, published: e.target.checked }))}
          />
          Publicado no site
        </label>

        <ModalActions>
          <Button type="button" variant="outline" onClick={() => void closeSlotModal()}>
            Cancelar
          </Button>
          <Button type="submit" form="schedule-slot-form" disabled={slotButton.disabled}>
            {slotButton.label}
          </Button>
        </ModalActions>
      </form>
    </AdminModal>
  );
}
