import type { PersonModalityRef } from "@/lib/people-form";
import { formatMoreLabel } from "@/lib/serializable-props";

const MAX_VISIBLE = 3;

type Props = {
  modalities: PersonModalityRef[];
  /** Accessible label for the list (i18n). */
  label: string;
  /**
   * «+N» overflow template when more than MAX_VISIBLE (must be a plain string
   * with `{n}`, e.g. `+{n}` — never a function, for RSC serialization).
   */
  moreLabelTemplate?: string;
  className?: string;
  /** Larger principal line (home featured card). */
  featured?: boolean;
  /** When false, hide the +N overflow badge (Home cards). */
  showOverflow?: boolean;
  /** When true, list every secondary modality (no +N truncation). */
  showAll?: boolean;
  /** When true, only render secondary modalities as grey pills (fighters cards). */
  secondaryOnly?: boolean;
};

/**
 * Principal modality prominently, then up to two more as secondary tags (+N if more).
 * Expects `modalities` already ordered with the principal first.
 */
export function PersonModalityTags({
  modalities,
  label,
  moreLabelTemplate = "+{n}",
  className = "",
  featured = false,
  showOverflow = true,
  showAll = false,
  secondaryOnly = false,
}: Props) {
  if (!modalities.length) return null;
  const [primary, ...rest] = modalities;
  const secondaries = showAll ? rest : rest.slice(0, MAX_VISIBLE - 1);
  const overflow = showAll || !showOverflow ? 0 : rest.length - secondaries.length;

  if (secondaryOnly) {
    const tags = showAll ? rest : secondaries;
    if (!tags.length) return null;
    return (
      <ul className={`flex flex-wrap gap-1.5 ${className}`} aria-label={label}>
        {tags.map((m) => (
          <li
            key={m.id}
            className="inline-flex rounded-full bg-panel-2 px-2.5 py-1 text-[0.65rem] uppercase tracking-wider text-cream/75"
          >
            {m.name}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className={className} aria-label={label}>
      <p
        className={
          featured
            ? "text-sm uppercase tracking-widest text-accent-bright"
            : "text-xs uppercase tracking-widest text-accent-bright"
        }
      >
        {primary.name}
      </p>
      {secondaries.length > 0 || overflow > 0 ? (
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {secondaries.map((m) => (
            <li
              key={m.id}
              className="border border-line-strong px-1.5 py-0.5 text-[0.65rem] uppercase tracking-wider text-cream/70"
            >
              {m.name}
            </li>
          ))}
          {overflow > 0 ? (
            <li className="px-1.5 py-0.5 text-[0.65rem] text-muted">
              {formatMoreLabel(moreLabelTemplate, overflow)}
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

/** Visible secondary tags count for tests (principal + up to 2 extras before +N). */
export const PERSON_MODALITY_TAGS_MAX = MAX_VISIBLE;
