import {
  DEFAULT_CLUB_NAME,
  DEFAULT_EMAIL_LAYOUT,
  defaultEmailContent,
  emailTemplateDefinition,
  isSafeEmailLink,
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
  primaryColor: DEFAULT_EMAIL_LAYOUT.primaryColor,
  footerText: null,
  social: [],
  legalNote: null,
  theme: DEFAULT_EMAIL_LAYOUT.theme,
  logoPosition: DEFAULT_EMAIL_LAYOUT.logoPosition,
  logoSize: DEFAULT_EMAIL_LAYOUT.logoSize,
  footerImageUrl: null,
  footerImagePosition: DEFAULT_EMAIL_LAYOUT.footerImagePosition,
  footerImageLinkUrl: null,
  textAlign: DEFAULT_EMAIL_LAYOUT.textAlign,
  signature: DEFAULT_EMAIL_LAYOUT.signature,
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
    if (all[name] === undefined) continue;
    const raw = all[name].trim();
    // mailto: / tel: contact links stay as-is; app paths become absolute http(s).
    all[name] = isSafeEmailLink(raw) ? raw : (toEmailLink(raw) ?? "");
  }
  // «Notificação»: a mensagem do admin já traz a despedida — não acrescentar a assinatura da Aparência.
  const layoutForRender =
    key === "notification" ? { ...layout, signature: "" } : layout;
  return renderEmail({
    content,
    layout: layoutForRender,
    vars: all,
    linkVariables,
    imageUrl: (k) => emailMediaUrl(k),
  });
}

type Renderer = (key: EmailTemplateKey, vars: Record<string, string>) => Promise<RenderedEmail | null>;

let current: Renderer | null = null;

/**
 * Set by EmailsService on start-up. Every sender — BullMQ workers, UsersMailer and Better
 * Auth (built outside Nest) — renders through here, so all emails use the edited templates.
 */
export function setEmailRenderer(renderer: Renderer | null): void {
  current = renderer;
}

/**
 * Any email the app sends, ready to go: the edited template and the club layout. Null when
 * an optional email was switched off in «Emails» (the caller sends nothing). If the
 * templates cannot be read (database down, or before Nest starts), the original wording is
 * sent anyway — a reset link or a receipt must never be lost to a template problem.
 */
export async function renderAppEmail(
  key: EmailTemplateKey,
  vars: Record<string, string>,
): Promise<RenderedEmail | null> {
  if (current) {
    try {
      return await current(key, vars);
    } catch {
      // fall through to the original wording
    }
  }
  return renderTemplateWith(key, defaultEmailContent(key), FALLBACK_EMAIL_LAYOUT, vars);
}

/** Same as renderAppEmail for emails that cannot be switched off (account, club inbox). */
export async function renderRequiredEmail(
  key: EmailTemplateKey,
  vars: Record<string, string>,
): Promise<RenderedEmail> {
  return (
    (await renderAppEmail(key, vars)) ??
    renderTemplateWith(key, defaultEmailContent(key), FALLBACK_EMAIL_LAYOUT, vars)
  );
}
