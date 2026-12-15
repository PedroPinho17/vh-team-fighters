"use client";

import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { DateField } from "@/components/ui/date-field";
import { TimeField } from "@/components/ui/time-field";
import type { ExceptionKind } from "./types";
import { SELECT_CLASS } from "./utils";
import type { ScheduleState } from "./use-schedule";

/** Create / edit a holiday or special hours. */
export function ExceptionModal({ screen }: { screen: ScheduleState }) {
  const {
    editingExceptionId,
    exceptionForm,
    setExceptionForm,
    exceptionFieldErrors,
    setExceptionFieldErrors,
    exceptionButton,
    closeExceptionModal,
    onSubmitException,
  } = screen;
  return (
    <AdminModal
      title={editingExceptionId ? "Editar exceção" : "Nova exceção"}
      description="Feriados e horários especiais substituem a grelha semanal nestas datas."
      onClose={() => {
        void closeExceptionModal();
      }}
      size="lg"
    >
      <form
        key={editingExceptionId ?? "new-exception"}
        id="schedule-exception-form"
        onSubmit={onSubmitException}
        className="grid gap-3"
        noValidate
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <FieldLabel htmlFor="exception-start" required>
              Data de início
            </FieldLabel>
            <DateField
              id="exception-start"
              value={exceptionForm.startDate || null}
              onChange={(iso) => {
                setExceptionForm((f) => ({
                  ...f,
                  startDate: iso ?? "",
                  endDate: !f.endDate || f.endDate === f.startDate ? (iso ?? "") : f.endDate,
                }));
                setExceptionFieldErrors((prev) => {
                  const { startDate: _s, endDate: _e, ...rest } = prev;
                  return rest;
                });
              }}
              required
              invalid={Boolean(exceptionFieldErrors.startDate)}
              aria-describedby={
                exceptionFieldErrors.startDate ? "exception-start-err" : undefined
              }
            />
            <FieldError id="exception-start-err">{exceptionFieldErrors.startDate}</FieldError>
          </div>
          <div className="space-y-1">
            <FieldLabel htmlFor="exception-end">Data de fim</FieldLabel>
            <DateField
              id="exception-end"
              value={exceptionForm.endDate || null}
              onChange={(iso) => {
                setExceptionForm((f) => ({ ...f, endDate: iso ?? "" }));
                setExceptionFieldErrors((prev) => {
                  const { endDate: _e, ...rest } = prev;
                  return rest;
                });
              }}
              invalid={Boolean(exceptionFieldErrors.endDate)}
              aria-describedby={
                exceptionFieldErrors.endDate
                  ? "exception-end-err exception-end-hint"
                  : "exception-end-hint"
              }
            />
            <FieldError id="exception-end-err">{exceptionFieldErrors.endDate}</FieldError>
            <FieldHint id="exception-end-hint">
              Opcional: se ficares em branco, usa-se a data de início.
            </FieldHint>
          </div>
        </div>

        <FieldLabel htmlFor="exception-kind" required>
          Tipo
        </FieldLabel>
        <select
          id="exception-kind"
          className={SELECT_CLASS}
          value={exceptionForm.kind}
          onChange={(e) =>
            setExceptionForm((f) => ({
              ...f,
              kind: e.target.value as ExceptionKind,
            }))
          }
          required
        >
          <option value="CLOSED">Encerrado</option>
          <option value="SPECIAL_HOURS">Horário especial</option>
        </select>

        {exceptionForm.kind === "SPECIAL_HOURS" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <FieldLabel htmlFor="exception-special-start">Hora início</FieldLabel>
              <TimeField
                id="exception-special-start"
                value={exceptionForm.specialStartTime}
                onChange={(hhmm) =>
                  setExceptionForm((f) => ({ ...f, specialStartTime: hhmm }))
                }
                optional
              />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="exception-special-end">Hora fim</FieldLabel>
              <TimeField
                id="exception-special-end"
                value={exceptionForm.specialEndTime}
                onChange={(hhmm) => {
                  setExceptionForm((f) => ({ ...f, specialEndTime: hhmm }));
                  setExceptionFieldErrors((prev) => {
                    const { specialEndTime: _t, ...rest } = prev;
                    return rest;
                  });
                }}
                optional
                invalid={Boolean(exceptionFieldErrors.specialEndTime)}
                aria-describedby={
                  exceptionFieldErrors.specialEndTime
                    ? "exception-special-end-err"
                    : undefined
                }
              />
              <FieldError id="exception-special-end-err">
                {exceptionFieldErrors.specialEndTime}
              </FieldError>
            </div>
          </div>
        ) : null}

        <FieldLabel htmlFor="exception-title" required>
          Título / Motivo
        </FieldLabel>
        <Input
          id="exception-title"
          value={exceptionForm.title}
          onChange={(e) => setExceptionForm((f) => ({ ...f, title: e.target.value }))}
          placeholder="Ex.: Feriado — 25 de Abril"
          required
          aria-invalid={exceptionFieldErrors.title ? true : undefined}
          aria-describedby={exceptionFieldErrors.title ? "exception-title-err" : undefined}
        />
        <FieldError id="exception-title-err">{exceptionFieldErrors.title}</FieldError>

        <FieldLabel htmlFor="exception-note">Nota</FieldLabel>
        <Textarea
          id="exception-note"
          value={exceptionForm.note}
          onChange={(e) => setExceptionForm((f) => ({ ...f, note: e.target.value }))}
          rows={3}
          placeholder="Opcional: mensagem extra no site"
        />

        <label className="flex min-h-11 items-center gap-2 text-sm sm:pointer-fine:min-h-0">
          <input
            type="checkbox"
            checked={exceptionForm.published}
            onChange={(e) =>
              setExceptionForm((f) => ({ ...f, published: e.target.checked }))
            }
          />
          Publicado no site
        </label>

        <ModalActions>
          <Button type="button" variant="outline" onClick={() => void closeExceptionModal()}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="schedule-exception-form"
            disabled={exceptionButton.disabled}
          >
            {exceptionButton.label}
          </Button>
        </ModalActions>
      </form>
    </AdminModal>
  );
}
