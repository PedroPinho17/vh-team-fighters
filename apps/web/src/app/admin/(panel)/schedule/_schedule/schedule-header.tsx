"use client";

import { Button } from "@/components/ui/button";
import type { ScheduleState } from "./use-schedule";

/** Title, «Novo» button and the two tabs. */
export function ScheduleHeader({ screen }: { screen: ScheduleState }) {
  const { tab, setTab, openNewSlot, openNewException } = screen;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl sm:text-5xl">Horários</h1>
        {tab === "slots" ? (
          <Button type="button" onClick={openNewSlot}>
            Novo horário
          </Button>
        ) : (
          <Button type="button" onClick={openNewException}>
            Nova exceção
          </Button>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Secções de horários"
        className="flex flex-wrap gap-2 border-b border-line pb-3"
      >
        <Button
          type="button"
          role="tab"
          aria-selected={tab === "slots"}
          variant={tab === "slots" ? "secondary" : "outline"}
          onClick={() => setTab("slots")}
        >
          Horário semanal
        </Button>
        <Button
          type="button"
          role="tab"
          aria-selected={tab === "exceptions"}
          variant={tab === "exceptions" ? "secondary" : "outline"}
          onClick={() => setTab("exceptions")}
        >
          Exceções e feriados
        </Button>
      </div>
    </>
  );
}
