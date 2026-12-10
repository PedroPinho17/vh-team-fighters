import type { PersonModalityRef } from "@/lib/people-form";

const MAX_VISIBLE = 3;

type Props = {
  modalities: PersonModalityRef[];
  /** Accessible label for the list (i18n). */
  label: string;
  /** «+N» overflow suffix when more than MAX_VISIBLE (i18n, receives the count). */
  moreLabel: (n: number) => string;
  className?: string;
  /** Larger principal line (home featured card). */
  featured?: boolean;
  /** When false, hide the +N overflow badge (Home cards). */
  showOverflow?: boolean;
};

/**
 * Principal modality prominently, then up to two more as secondary tags (+N if more).
 * Expects `modalities` already ordered with the principal first.
 */
export function PersonModalityTags({
  modalities,
  label,
  moreLabel,
  className = "",
  featured = false,
  showOverflow = true,
}: Props) {
  if (!modalities.length) return null;
  const [primary, ...rest] = modalities;
  const visible = rest.slice(0, MAX_VISIBLE - 1);
  const overflow = showOverflow ? rest.length - visible.length : 0;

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
      {visible.length > 0 || overflow > 0 ? (
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {visible.map((m) => (
            <li
              key={m.id}
              className="border border-line-strong px-1.5 py-0.5 text-[0.65rem] uppercase tracking-wider text-cream/70"
            >
              {m.name}
            </li>
          ))}
          {overflow > 0 ? (
            <li className="px-1.5 py-0.5 text-[0.65rem] text-muted">{moreLabel(overflow)}</li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

/** Visible secondary tags count for tests (principal + up to 2 extras before +N). */
export const PERSON_MODALITY_TAGS_MAX = MAX_VISIBLE;
