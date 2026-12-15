"use client";

import { Button } from "@/components/ui/button";
import type { MembersGridState } from "./use-members-grid";

/** Title, main actions and the page messages. */
export function MembersHeader({ grid }: { grid: MembersGridState }) {
  const {
    formOpen,
    openCreate,
    mode,
    title,
    subtitle,
    paymentsEnabled,
    setImportAthletesOpen,
    setNotify,
    canNotify,
    msg,
    notice,
    setNotice,
    memberErrors,
    setGenOpen,
    genLabel,
  } = grid;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl">{title}</h1>
          <p className="mt-2 text-sm text-muted">{subtitle}</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">
          {mode === "member" && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                memberErrors.reset();
                setGenOpen(true);
              }}
            >
              {genLabel}
            </Button>
          )}
          {canNotify && (
            <Button type="button" variant="secondary" onClick={() => setNotify({})}>
              Enviar notificação
            </Button>
          )}
          {mode === "athlete" && paymentsEnabled && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setImportAthletesOpen(true)}
            >
              Importar Excel
            </Button>
          )}
          <Button type="button" onClick={openCreate}>
            Novo
          </Button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-md border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-100"
        >
          <span>{notice}</span>
          <button
            type="button"
            className="text-xs text-emerald-100/70 underline hover:text-emerald-50"
            onClick={() => setNotice("")}
          >
            Fechar
          </button>
        </div>
      )}
      {msg && !formOpen && (
        <p role="alert" className="text-sm text-red-200">
          {msg}
        </p>
      )}
    </>
  );
}
