/** Pure helpers for the rich parts of the public assistant's replies (testable without DOM). */

/** A published modality, as the chat needs it to turn names into links. */
export type ChatModality = { slug: string; name: string; category?: string | null };

export type ModalityGroup = { key: string; label: string; items: ChatModality[] };

/** Lowercase, without accents, so «Musculação» matches «musculacao». */
export function foldText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whole-word match of `name` in already folded text. */
function mentions(foldedText: string, name: string): boolean {
  const folded = foldText(name).trim();
  if (!folded) return false;
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(folded)}(?=$|[^\\p{L}\\p{N}])`, "u").test(foldedText);
}

/**
 * Modalities the reply names, in the club's order. Only when it names at least `min` of them:
 * a reply that mentions one modality in passing is not a list of modalities.
 */
export function mentionedModalities(reply: string, modalities: readonly ChatModality[], min = 2): ChatModality[] {
  const folded = foldText(reply);
  const found = modalities.filter((m) => mentions(folded, m.name));
  return found.length >= min ? found : [];
}

/**
 * Groups by the modality category, in the order of `categoryOrder`; modalities with no
 * (or an unknown) category go last under `otherLabel`.
 */
export function groupModalities(
  list: readonly ChatModality[],
  categoryOrder: readonly string[],
  labels: Readonly<Record<string, string>>,
  otherLabel: string,
): ModalityGroup[] {
  const groups = new Map<string, ModalityGroup>();
  for (const modality of list) {
    const key = modality.category && categoryOrder.includes(modality.category) ? modality.category : "";
    const group = groups.get(key) ?? { key, label: key ? (labels[key] ?? otherLabel) : otherLabel, items: [] };
    group.items.push(modality);
    groups.set(key, group);
  }
  const rank = (key: string) => (key ? categoryOrder.indexOf(key) : categoryOrder.length);
  return [...groups.values()].sort((a, b) => rank(a.key) - rank(b.key));
}

/**
 * A list item that only names a modality (optionally followed by a short note after «-», «:» or
 * «(»): the pills already show it, so the plain list would repeat it.
 */
export function isModalityOnlyItem(item: string, modalities: readonly ChatModality[]): boolean {
  const head = foldText(item.replace(/\*\*/g, "")).split(/\s[-–—:]\s|:\s|\s\(/)[0].trim();
  return modalities.some((m) => foldText(m.name).trim() === head);
}

const TOPIC_RE =
  /\b(horario|schedule|timetable|horaire|modalidad|modalit|disciplin|classes|treino|entrenamiento|entrainement|preco|precio|price|prix|tarif|custa|cuesta|cost|mensalidade|mensualidad|monthly|quota|cuota)/;

/**
 * Whether a reply is about the schedule, the modalities or prices (in any of the 4 languages),
 * looking at the question and the reply: those end with «Ver horários» and «Marcar aula grátis».
 */
export function isTrialTopic(question: string, reply: string): boolean {
  return TOPIC_RE.test(foldText(`${question}\n${reply}`));
}

/**
 * Link target allowed in a reply: a site path («/horarios», not «//host»), https, mailto, tel,
 * or the WhatsApp short link. Anything else (javascript:, data:, http:) stays plain text.
 */
export function safeChatHref(raw: string): string | null {
  const href = raw.trim();
  if (/^\/(?!\/)[^\s]*$/.test(href)) return href;
  if (/^(mailto|tel):[^\s]+$/i.test(href)) return href;
  try {
    const url = new URL(href);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** True for links that leave the site (opened in a new tab). */
export function isExternalHref(href: string): boolean {
  return /^https:/i.test(href);
}
