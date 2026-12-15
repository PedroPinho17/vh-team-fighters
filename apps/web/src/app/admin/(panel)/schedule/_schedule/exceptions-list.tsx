"use client";

import { AdminListBody } from "@/components/admin/admin-list-body";
import { shouldHandleRowDoubleClick } from "@/lib/admin-row-dblclick";
import { Button } from "@/components/ui/button";
import type { ScheduleExceptionRow } from "./types";
import { formatExceptionDates } from "./utils";
import type { ScheduleState } from "./use-schedule";

/** Upcoming and past exceptions. */
export function ExceptionsList({ screen }: { screen: ScheduleState }) {
  const {
    loading,
    exceptions,
    pastOpen,
    setPastOpen,
    upcomingExceptions,
    pastExceptions,
    openNewException,
    startEditException,
    removeException,
  } = screen;
  function renderExceptionCard(row: ScheduleExceptionRow) {
    return (
      <li
        key={row.id}
        title="Duplo clique para editar"
        onDoubleClick={(e) => {
          if (shouldHandleRowDoubleClick(e)) void startEditException(row);
        }}
        className="flex cursor-pointer flex-col gap-3 border border-line bg-panel p-4 text-cream hover:bg-panel-2/40 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`border px-2 py-0.5 text-xs font-medium ${
                row.kind === "CLOSED"
                  ? "border-red-400/50 bg-red-500/10 text-red-100"
                  : "border-amber-400/50 bg-amber-500/10 text-amber-100"
              }`}
            >
              {row.kind === "CLOSED" ? "Encerrado" : "Horário especial"}
            </span>
            {row.published === false && (
              <span className="text-xs text-muted">rascunho</span>
            )}
          </div>
          <p className="font-semibold">{row.title}</p>
          <p className="text-sm text-muted">{formatExceptionDates(row)}</p>
          {row.kind === "SPECIAL_HOURS" && row.specialStartTime && row.specialEndTime ? (
            <p className="text-sm text-cream/80">
              {row.specialStartTime}–{row.specialEndTime}
            </p>
          ) : null}
          {row.note ? <p className="text-sm text-cream/70">{row.note}</p> : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
          <Button size="sm" variant="outline" onClick={() => startEditException(row)}>
            Editar
          </Button>
          <Button size="sm" variant="destructive" onClick={() => removeException(row)}>
            Apagar
          </Button>
        </div>
      </li>
    );
  }
  return (
    <AdminListBody
      loading={loading}
      empty={!loading && exceptions.length === 0}
      emptyTitle="Ainda sem exceções"
      emptyDescription="Marca um feriado ou um horário especial sem alterar a grelha semanal."
      actionLabel="Nova exceção"
      onAction={openNewException}
      skeletonCols={2}
    >
      <div className="space-y-6">
        {upcomingExceptions.length > 0 ? (
          <section>
            <h2 className="mb-2 font-display text-2xl tracking-wide text-cream">
              Próximas
            </h2>
            <ul className="space-y-2">{upcomingExceptions.map(renderExceptionCard)}</ul>
          </section>
        ) : (
          !loading &&
          pastExceptions.length > 0 && (
            <p className="text-sm text-muted">Não há exceções futuras.</p>
          )
        )}

        {pastExceptions.length > 0 ? (
          <section>
            <button
              type="button"
              className="flex w-full items-center justify-between border border-line bg-panel/60 px-4 py-3 text-left text-sm text-cream hover:bg-panel"
              aria-expanded={pastOpen}
              onClick={() => setPastOpen((v) => !v)}
            >
              <span>Exceções passadas ({pastExceptions.length})</span>
              <span className="text-muted">{pastOpen ? "Ocultar" : "Mostrar"}</span>
            </button>
            {pastOpen ? (
              <ul className="mt-2 space-y-2 opacity-80">
                {pastExceptions.map(renderExceptionCard)}
              </ul>
            ) : null}
          </section>
        ) : null}
      </div>
    </AdminListBody>
  );
}
