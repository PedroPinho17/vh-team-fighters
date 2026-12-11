/**
 * Delete-confirm helpers for admin list pages that hard-delete (no soft delete / undo).
 * The confirm text must name the item so the admin knows exactly what is being removed.
 */

const MAX_LABEL_LENGTH = 80;

function clean(label: string | null | undefined): string {
  const collapsed = (label ?? "").replace(/\s+/g, " ").trim();
  if (collapsed.length <= MAX_LABEL_LENGTH) return collapsed;
  return `${collapsed.slice(0, MAX_LABEL_LENGTH - 1).trimEnd()}…`;
}

/** `Apagar «<nome>»? Esta ação é permanente.` — falls back to a generic noun if the label is empty. */
export function buildDeleteConfirm(label: string | null | undefined, fallback = "este registo"): string {
  const name = clean(label);
  return name
    ? `Apagar «${name}»? Esta ação é permanente.`
    : `Apagar ${fallback}? Esta ação é permanente.`;
}

/** Gallery items have no title: prefer alt text, then album, then the file name. */
export function galleryItemLabel(item: {
  alt?: string | null;
  album?: { name?: string | null } | null;
  imageKey?: string | null;
}): string {
  const alt = clean(item.alt);
  if (alt) return alt;
  const file = (item.imageKey ?? "").split("/").pop() ?? "";
  const album = clean(item.album?.name);
  if (album && file) return `${file} (${album})`;
  return file || album;
}

/** Schedule slots have no title: "<modalidade> · <dia> <início>-<fim>". */
export function scheduleSlotLabel(
  slot: { day: string; startTime: string; endTime: string; modality: string },
  dayLabels: Record<string, string> = {},
): string {
  return `${slot.modality} · ${dayLabels[slot.day] ?? slot.day} ${slot.startTime}-${slot.endTime}`;
}
