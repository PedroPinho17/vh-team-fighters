import {
  DEFAULT_CLUB_NAME,
  DEFAULT_EMAIL_PRIMARY_COLOR,
  defaultEmailContent,
  emailTemplateDefinition,
  type EmailTemplateContent,
  type EmailTemplateKey,
} from "@vh/shared";
import { renderEmail, type RenderedEmail, type ResolvedEmailLayout } from "./email-renderer";
import { emailAppBase, emailMediaUrl, toEmailLink } from "./email-urls";

/** Layout used before anything is configured (and when the database cannot be read). */
export const FALLBACK_EMAIL_LAYOUT: ResolvedEmailLayout = {
  clubName: DEFAULT_CLUB_NAME,
  logoUrl: null,
  headerImageUrl: null,
  primaryColor: DEFAULT_EMAIL_PRIMARY_COLOR,
  footerText: null,
  social: [],
  legalNote: null,
};

/**
 * One email ready to send: adds {clube} and {link_site}, makes every link variable an
 * absolute email-safe URL (never localhost), then renders layout + blocks.
 */
export function renderTemplateWith(
  key: EmailTemplateKey,
  content: EmailTemplateContent,
  layout: ResolvedEmailLayout,
  vars: Record<string, string>,
): RenderedEmail {
  const def = emailTemplateDefinition(key);
  if (!def) throw new Error(`Modelo de email desconhecido: ${key}`);
  const linkVariables = def.variables.filter((v) => v.link).map((v) => v.key);
  const all: Record<string, string> = { clube: layout.clubName, link_site: emailAppBase(), ...vars };
  for (const name of linkVariables) {
    if (all[name] !== undefined) all[name] = toEmailLink(all[name]) ?? "";
  }
  return renderEmail({ content, layout, vars: all, linkVariables, imageUrl: (k) => emailMediaUrl(k) });
}

type Renderer = (key: EmailTemplateKey, vars: Record<string, string>) => Promise<RenderedEmail | null>;

let current: Renderer | null = null;

/** Set by EmailsService on start-up so Better Auth (built outside Nest) uses the edited email. */
export function setAuthEmailRenderer(renderer: Renderer | null): void {
  current = renderer;
}

/**
 * Account emails sent from outside Nest (password reset). Uses the edited template and
 * layout when available; if the database cannot be read, the original wording is sent
 * anyway — a reset link must never be lost to a template problem.
 */
export async function renderAuthEmail(
  key: EmailTemplateKey,
  vars: Record<string, string>,
): Promise<RenderedEmail> {
  if (current) {
    try {
      const out = await current(key, vars);
      if (out) return out;
    } catch {
      // fall through to the original wording
    }
  }
  return renderTemplateWith(key, defaultEmailContent(key), FALLBACK_EMAIL_LAYOUT, vars);
}
