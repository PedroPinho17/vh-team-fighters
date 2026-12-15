"use client";

import { AdminListBody } from "@/components/admin/admin-list-body";
import { shouldHandleRowDoubleClick } from "@/lib/admin-row-dblclick";
import { scheduleSlotLabel } from "@/lib/admin-delete";
import { Button } from "@/components/ui/button";
import { dayLabels } from "@/lib/utils";
import type { ScheduleState } from "./use-schedule";

/** Weekly grid of slots, by day. */
export function SlotsList({ screen }: { screen: ScheduleState }) {
  const { loading, slots, grouped, openNewSlot, startEditSlot, duplicateSlot, removeSlot } = screen;
  return (
    <AdminListBody
      loading={loading}
      empty={!loading && slots.length === 0}
      emptyTitle="Ainda sem horários"
      emptyDescription="Cria o primeiro horário."
      actionLabel="Novo horário"
      onAction={openNewSlot}
      skeletonCols={3}
    >
      <div className="space-y-6">
        {grouped.map((group) => (
          <section key={group.day}>
            <h2 className="mb-2 font-display text-2xl tracking-wide text-cream">
              {dayLabels[group.day] ?? group.day}
            </h2>
            <ul className="space-y-2">
              {group.items.map((s) => {
                const chips = s.modalities?.length
                  ? s.modalities
                  : s.modality
                    ? [{ id: s.id, name: s.modality, slug: "" }]
                    : [];
                return (
                  <li
                    key={s.id}
                    title="Duplo clique para editar"
                    onDoubleClick={(e) => {
                      if (shouldHandleRowDoubleClick(e)) void startEditSlot(s);
                    }}
                    className="flex cursor-pointer flex-col gap-3 border border-line bg-panel p-4 text-cream hover:bg-panel-2/40 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold">
                        {s.startTime}–{s.endTime}
                        {s.level ? ` · ${s.level}` : ""}
                        {s.published === false && (
                          <span className="ml-2 text-xs text-muted">rascunho</span>
                        )}
                      </p>
                      {chips.length > 0 ? (
                        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Modalidades">
                          {chips.map((m) => (
                            <li
                              key={m.id}
                              className="border border-line-strong px-2 py-0.5 text-xs text-cream/80"
                            >
                              {m.name}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {s.overlapWarnings?.length ? (
                        <p className="mt-2 text-xs text-amber-100/90">
                          {s.overlapWarnings.join(" ")}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
                      <Button size="sm" variant="outline" onClick={() => startEditSlot(s)}>
                        Editar
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => duplicateSlot(s)}>
                        Duplicar
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => removeSlot(s.id, scheduleSlotLabel(s, dayLabels))}
                      >
                        Apagar
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </AdminListBody>
  );
}
