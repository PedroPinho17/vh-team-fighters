import { publicGet } from "@/lib/api";
import { getRequestLocale } from "@/lib/locale-server";
import { t, weekdayLabel } from "@/lib/i18n";
import { getFormat } from "@/lib/format";
import {
  formatSlotModalities,
  groupSlotsByDay,
  type ScheduleSlot,
} from "@/lib/schedule-week";
import type { Metadata } from "next";
import { getSiteContent } from "@/lib/site-content";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).schedule;
  return { title: copy.title, description: copy.intro };
}

export default async function HorariosPage() {
  const locale = await getRequestLocale();
  const copy = t(locale).schedule;
  const { formatList } = getFormat(locale);
  const [slots, content] = await Promise.all([
    publicGet<ScheduleSlot[]>("/api/public/schedule").catch(() => [] as ScheduleSlot[]),
    getSiteContent(),
  ]);
  const byDay = groupSlotsByDay(slots);
  const sorted = byDay.flatMap((g) => g.items);
  const catalog = content.modalities.filter((m) => m.published !== false && m.slug);
  const modalityBlocks = catalog
    .map((m) => {
      const items = slots.filter((s) =>
        s.modalities?.some((mod) => mod.id === m.id || mod.slug === m.slug),
      );
      return { modality: m, byDay: groupSlotsByDay(items) };
    })
    .filter((b) => b.byDay.length > 0);

  return (
    <div className="bg-ink text-cream">
      <div className="mx-auto max-w-6xl px-5 pb-20 pt-10 md:pt-14">
        <h1 id="top" className="scroll-mt-24 font-display text-6xl tracking-wide">
          {copy.title}
        </h1>
        <p className="mt-3 max-w-2xl text-cream/85">{copy.intro}</p>

        {/* Mobile: cards por dia */}
        <div className="mt-12 space-y-6 md:hidden">
          {byDay.map((group) => (
            <section key={group.day} className="border border-line bg-panel">
              <h2 className="bg-ink px-4 py-3 font-display text-2xl tracking-wide text-cream">
                {weekdayLabel(group.day, locale)}
              </h2>
              <ul className="divide-y divide-line">
                {group.items.map((s) => (
                  <li key={s.id} className="px-4 py-4">
                    <p className="font-semibold">
                      {s.startTime} – {s.endTime}
                    </p>
                    <p className="mt-1 text-sm">{formatSlotModalities(s, formatList)}</p>
                    {s.level && <p className="mt-1 text-sm text-muted">{s.level}</p>}
                    {s.note && <p className="mt-1 text-xs text-muted">{s.note}</p>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!slots.length && (
            <p className="border border-line bg-panel p-6 text-muted">{copy.empty}</p>
          )}
        </div>

        {/* Desktop: tabela */}
        <div className="mt-12 hidden overflow-hidden border border-line md:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-panel-2 text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">{copy.day}</th>
                <th className="px-4 py-3 font-medium">{copy.time}</th>
                <th className="px-4 py-3 font-medium">{copy.modality}</th>
                <th className="px-4 py-3 font-medium">{copy.level}</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <td className="px-4 py-4 font-semibold">{weekdayLabel(s.day, locale)}</td>
                  <td className="px-4 py-4">
                    {s.startTime} – {s.endTime}
                  </td>
                  <td className="px-4 py-4">{formatSlotModalities(s, formatList)}</td>
                  <td className="px-4 py-4 text-cream/85">{s.level ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!slots.length && <p className="p-6 text-muted">{copy.empty}</p>}
        </div>

        {/* Anchors for /horarios#slug (only modalities with published slots). */}
        {modalityBlocks.length > 0 ? (
          <div className="mt-16 space-y-10">
            {modalityBlocks.map(({ modality, byDay: groups }) => (
              <section
                key={modality.id}
                id={modality.slug}
                className="scroll-mt-24 border border-line bg-panel p-5"
              >
                <h2 className="font-display text-3xl tracking-wide">{modality.name}</h2>
                <div className="mt-4 space-y-4">
                  {groups.map((g) => (
                    <div key={g.day}>
                      <h3 className="text-xs font-semibold uppercase tracking-widest text-muted">
                        {weekdayLabel(g.day, locale)}
                      </h3>
                      <ul className="mt-2 space-y-1">
                        {g.items.map((s) => (
                          <li key={s.id} className="text-sm text-cream/85">
                            {s.startTime}–{s.endTime}
                            {s.level ? ` · ${s.level}` : ""}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
