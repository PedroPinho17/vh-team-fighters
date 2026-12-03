import { publicGet } from "@/lib/api";
import { getRequestLocale } from "@/lib/locale-server";
import { t, weekdayLabel } from "@/lib/i18n";
import type { Metadata } from "next";

type Slot = {
  id: string;
  day: string;
  startTime: string;
  endTime: string;
  modality: string;
  level?: string | null;
  note?: string | null;
};

const dayOrder = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
];

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).schedule;
  return { title: copy.title, description: copy.intro };
}

export default async function HorariosPage() {
  const locale = await getRequestLocale();
  const copy = t(locale).schedule;
  const slots = await publicGet<Slot[]>("/api/public/schedule").catch(() => [] as Slot[]);
  const sorted = [...slots].sort(
    (a, b) =>
      dayOrder.indexOf(a.day) - dayOrder.indexOf(b.day) ||
      a.startTime.localeCompare(b.startTime),
  );

  const byDay = dayOrder
    .map((day) => ({
      day,
      items: sorted.filter((s) => s.day === day),
    }))
    .filter((g) => g.items.length);

  return (
    <div className="bg-ink text-cream">
      <div className="mx-auto max-w-6xl px-5 pb-20 pt-10 md:pt-14">
        <h1 className="font-display text-6xl tracking-wide">{copy.title}</h1>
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
                    <p className="mt-1 text-sm">{s.modality}</p>
                    {s.level && <p className="mt-1 text-sm text-muted">{s.level}</p>}
                    {s.note && <p className="mt-1 text-xs text-muted">{s.note}</p>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!slots.length && (
            <p className="border border-line bg-panel p-6 text-muted">
              {copy.empty}
            </p>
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
                  <td className="px-4 py-4">{s.modality}</td>
                  <td className="px-4 py-4 text-cream/85">{s.level ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!slots.length && (
            <p className="p-6 text-muted">
              {copy.empty}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
