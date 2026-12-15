"use client";

import { formatExamPrice, SESSION_STATUS_LABEL } from "@/lib/graduacoes-admin";
import { Button } from "@/components/ui/button";
import type { GraduacoesState } from "./use-graduacoes-admin";

/** «Convocatórias»: exam sessions. */
export function SessionsTab({ screen }: { screen: GraduacoesState }) {
  const { sessions, resultsBanner, openNewSession, openNotify, openResults } = screen;
  return (
    <>
      <div className="space-y-4">
        <div className="flex justify-end">
          <Button type="button" onClick={openNewSession}>
            Nova convocatória
          </Button>
        </div>
        {sessions.length === 0 ? (
          <p className="text-sm text-muted">Ainda não há convocatórias nesta modalidade.</p>
        ) : (
          <ul className="space-y-3">
            {sessions.map((session) => (
              <li
                key={session.id}
                className="flex flex-col gap-3 rounded-md border border-line bg-panel p-4 md:flex-row md:items-center md:justify-between"
              >
                <div>
                  <p className="font-medium text-cream">{session.title}</p>
                  <p className="mt-1 text-sm text-muted">
                    {session.examDate}
                    {session.examTime ? ` · ${session.examTime}` : ""} ·{" "}
                    {formatExamPrice(session.priceCents)} ·{" "}
                    <span className="text-cream">{SESSION_STATUS_LABEL[session.status]}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {session.candidateCounts.total} convocados · {session.candidateCounts.passed}{" "}
                    passaram · {session.candidateCounts.failed} não passaram ·{" "}
                    {session.candidateCounts.absent} faltaram · {session.candidateCounts.pending}{" "}
                    por decidir
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {session.status !== "COMPLETED" && (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => openNotify(session)}
                      >
                        Notificar convocados
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => void openResults(session.id)}
                      >
                        Registar resultados
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {resultsBanner && (
          <div
            className="rounded-md border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-cream"
            role="status"
          >
            {resultsBanner}
          </div>
        )}
      </div>
    </>
  );
}
