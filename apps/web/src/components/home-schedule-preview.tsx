"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { PublicLocale } from "@/lib/locale";
import { weekdayLabel } from "@/lib/i18n";
import { getFormat } from "@/lib/format";
import {
  formatSlotModalities,
  groupSlotsByDay,
  uniqueModalities,
  type ScheduleSlot,
  type WeekDayCode,
} from "@/lib/schedule-week";

type Props = {
  slots: ScheduleSlot[];
  /** Today in Europe/Lisbon, computed on the server so hydration matches. */
  today: WeekDayCode;
  locale: PublicLocale;
  title: string;
  empty: string;
  filterAll: string;
  todayLabel: string;
  fullLink: string;
  dayLabel: string;
  timeLabel: string;
  modalityLabel: string;
  levelLabel: string;
};

export function HomeSchedulePreview({
  slots,
  today,
  locale,
  title,
  empty,
  filterAll,
  todayLabel,
  fullLink,
  dayLabel,
  timeLabel,
  modalityLabel,
  levelLabel,
}: Props) {
  const [filter, setFilter] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(today);
  const { formatList } = getFormat(locale);
  const modalities = useMemo(() => uniqueModalities(slots), [slots]);
  const filtered = useMemo(
    () =>
      filter
        ? slots.filter((s) =>
            s.modalities?.some((m) => m.name === filter) || s.modality === filter,
          )
        : slots,
    [slots, filter],
  );
  const groups = useMemo(() => groupSlotsByDay(filtered), [filtered]);
  if (!slots.length) {
    return (
      <section className="border-t border-line bg-panel text-cream">
        <div className="mx-auto max-w-6xl px-5 py-16 md:py-20">
          <h2 className="font-display text-5xl tracking-wide">{title}</h2>
          <p className="mt-6 border border-line bg-ink px-5 py-6 text-muted">{empty}</p>
        </div>
      </section>
    );
  }

  return (
    <section className="border-t border-line bg-panel text-cream">
      <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-5xl tracking-wide">{title}</h2>
          <Link
            href="/horarios"
            className="inline-flex min-h-11 items-center text-sm uppercase tracking-widest text-accent-bright hover:text-cream"
          >
            {fullLink}
          </Link>
        </div>

        {modalities.length > 1 && (
          <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label={filterAll}>
            <button
              type="button"
              aria-pressed={filter === null}
              onClick={() => setFilter(null)}
              className={`min-h-11 border px-3 py-1.5 text-xs uppercase tracking-widest transition sm:pointer-fine:min-h-0 ${
                filter === null
                  ? "border-accent bg-accent/20 text-cream"
                  : "border-line text-muted hover:border-cream/40 hover:text-cream"
              }`}
            >
              {filterAll}
            </button>
            {modalities.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={filter === m}
                onClick={() => setFilter(m)}
                className={`min-h-11 border px-3 py-1.5 text-xs uppercase tracking-widest transition sm:pointer-fine:min-h-0 ${
                  filter === m
                    ? "border-accent bg-accent/20 text-cream"
                    : "border-line text-muted hover:border-cream/40 hover:text-cream"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        )}

        <div className="mt-8 space-y-3 md:hidden">
          {groups.map((g) => {
            const isToday = g.day === today;
            const open = openDay === g.day;
            return (
              <div
                key={g.day}
                className={`border ${isToday ? "border-accent" : "border-line"} bg-ink`}
              >
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenDay(open ? null : g.day)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left"
                >
                  <span className="font-display text-2xl tracking-wide">
                    {weekdayLabel(g.day, locale)}
                    {isToday && (
                      <span className="ml-2 align-middle text-xs font-sans uppercase tracking-widest text-accent-bright">
                        {todayLabel}
                      </span>
                    )}
                  </span>
                  <span aria-hidden className="text-muted">
                    {open ? "−" : "+"}
                  </span>
                </button>
                {open && (
                  <ul className="divide-y divide-line border-t border-line">
                    {g.items.map((s) => (
                      <li key={s.id} className="px-4 py-3 text-sm">
                        <p className="font-semibold">
                          {s.startTime} – {s.endTime}
                        </p>
                        <p className="mt-0.5 text-cream/85">
                          {formatSlotModalities(s, formatList)}
                        </p>
                        {s.level && <p className="mt-0.5 text-muted">{s.level}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-8 hidden overflow-hidden border border-line md:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-ink text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">{dayLabel}</th>
                <th className="px-4 py-3 font-medium">{timeLabel}</th>
                <th className="px-4 py-3 font-medium">{modalityLabel}</th>
                <th className="px-4 py-3 font-medium">{levelLabel}</th>
              </tr>
            </thead>
            <tbody>
              {groups.flatMap((g) =>
                g.items.map((s, i) => {
                  const isToday = g.day === today;
                  return (
                    <tr
                      key={s.id}
                      className={`border-t border-line ${isToday ? "bg-accent/10" : ""}`}
                    >
                      <td className="px-4 py-3 font-semibold">
                        {i === 0 ? (
                          <>
                            {weekdayLabel(g.day, locale)}
                            {isToday && (
                              <span className="ml-2 text-xs font-normal uppercase tracking-widest text-accent-bright">
                                {todayLabel}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="sr-only">{weekdayLabel(g.day, locale)}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {s.startTime} – {s.endTime}
                      </td>
                      <td className="px-4 py-3">{formatSlotModalities(s, formatList)}</td>
                      <td className="px-4 py-3 text-muted">{s.level ?? "—"}</td>
                    </tr>
                  );
                }),
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
