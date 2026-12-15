import type { Messages } from "@/lib/i18n";

/**
 * Texts the public client components need, picked on the server from `t(locale)`.
 * Client components get these as props instead of importing `@/lib/i18n`, so the
 * four-language dictionary never ships to the browser with the header, the language
 * selector or the chat button (smaller JavaScript on every public page, mostly felt on phones).
 * Only `import type` from `@/lib/i18n` here: this file must stay free of the dictionary.
 */

export type HeaderLabels = {
  nav: Messages["nav"];
  homeLink: string;
  mainNav: string;
  submenu: string;
  enroll: string;
  menuOpen: string;
  menuClose: string;
  mobileMenu: string;
  language: string;
  /** Hidden text for the red dot next to «Associação» («evento em breve»). */
  associationSoon: string;
};

export function headerLabels(copy: Messages): HeaderLabels {
  return {
    nav: copy.nav,
    homeLink: copy.homeLink,
    mainNav: copy.mainNav,
    submenu: copy.submenu,
    enroll: copy.cta.enroll,
    menuOpen: copy.menuOpen,
    menuClose: copy.menuClose,
    mobileMenu: copy.mobileMenu,
    language: copy.language,
    associationSoon: copy.association.eventSoon,
  };
}

export type PublicChatCopy = {
  chat: Messages["chat"];
  title: string;
  questions: Messages["chatQuestions"];
};

export function publicChatCopy(copy: Messages): PublicChatCopy {
  return { chat: copy.chat, title: copy.assistant.title, questions: copy.chatQuestions };
}
