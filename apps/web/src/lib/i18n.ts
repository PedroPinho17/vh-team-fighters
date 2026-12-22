import type { BrandConfig } from "@vh/shared";
import type { PublicLocale } from "./locale";
import { ASSOCIATION_COPY } from "./i18n/association";
import { BACKOFFICE_COPY } from "./i18n/backoffice";
import { CHAT_COPY } from "./i18n/chat";
import { CLUB_COPY } from "./i18n/club";
import { CONTACT_HOME_COPY } from "./i18n/contact-home";
import { ENROLLMENT_COPY } from "./i18n/enrollment";
import { FORM_FIELDS_COPY } from "./i18n/form-fields";
import { isPack, localize, type Localized, type Pack } from "./i18n/pack";
import { PUSH_COPY } from "./i18n/push";
import { SCHEDULE_COPY } from "./i18n/schedule";
import { SITE_SHELL_COPY } from "./i18n/site-shell";

export { weekdayLabel, weekdayShortLabel } from "./i18n/schedule";

/**
 * Every public UI string, once per language. Admin stays on the Portuguese copy.
 * The texts live by area in lib/i18n/; this keeps the one dictionary, in the same order.
 */
export const UI_COPY = {
  ...SITE_SHELL_COPY,
  ...ENROLLMENT_COPY,
  ...CHAT_COPY,
  ...SCHEDULE_COPY,
  ...CONTACT_HOME_COPY,
  ...CLUB_COPY,
  ...ASSOCIATION_COPY,
  ...FORM_FIELDS_COPY,
  ...BACKOFFICE_COPY,
  ...PUSH_COPY,
} as const;

export type Messages = Omit<Localized<typeof UI_COPY>, "nav" | "weekdays" | "weekdaysShort"> & {
  /** Looked up by any href / weekday code; unknown keys are undefined. */
  nav: Record<string, string>;
  weekdays: Record<string, string>;
  weekdaysShort: Record<string, string>;
};

/** Public copy in one language; client components pass useBrand() (see localize). */
export function t(locale: PublicLocale, brand?: BrandConfig): Messages {
  return localize(UI_COPY, locale, brand) as Messages;
}

/** Standard nav labels stay in the dictionary. Custom CMS labels are kept as returned. */
export function navLabel(href: string, label: string, locale: PublicLocale): string {
  const translated = t(locale).nav[href];
  const portuguese = UI_COPY.nav[href as keyof typeof UI_COPY.nav]?.pt;
  if (translated && portuguese && label === portuguese) return translated;
  return label;
}

export function planCycleLabel(cycle: string, locale: PublicLocale): string {
  const copy = t(locale).plans;
  return cycle === "ANNUAL" ? copy.cycleAnnual : copy.cycleMonthly;
}

/** Walks the source tree so tests can prove every language has the same strings. */
export function dictionaryPacks(): Pack[] {
  const found: Pack[] = [];
  const walk = (node: unknown) => {
    if (isPack(node)) {
      found.push(node);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (node && typeof node === "object") Object.values(node).forEach(walk);
  };
  walk(UI_COPY);
  return found;
}
