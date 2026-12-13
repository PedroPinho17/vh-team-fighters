import { INVALID_PHONE_MESSAGE, isSafeHref, isValidPhone } from "@vh/shared";
import type { ApiFieldRule, FieldErrors } from "@/hooks/use-field-errors";
import { eurosInputToCents } from "@/lib/billing";
import { isPlausibleEmail } from "@/lib/form-ux";

/**
 * Per-field validators for Planos, Pedidos de inscrição, Páginas and Página inicial
 * (docs/ux-checklist.md §2). Keys are the form's field names, in page order, so the
 * first invalid one is the one focused. Limits match the API DTOs.
 */

/** Plan.name VARCHAR(120); PLAN_AMOUNT_CENTS_MAX and PLAN_SORT_ORDER_MAX in plans.dto.ts. */
export const PLAN_NAME_MAX = 120;
export const PLAN_DESCRIPTION_MAX = 2000;
export const PLAN_AMOUNT_CENTS_MAX = 10_000_000;
export const PLAN_SORT_ORDER_MAX = 100_000;

export function planFormErrors(form: {
  name: string;
  description: string;
  priceEuros: string;
  dueDay: string;
  sortOrder: string;
}): FieldErrors {
  const errors: FieldErrors = {};
  const name = form.name.trim();
  if (!name) errors.name = "Indica o nome do plano.";
  else if (name.length > PLAN_NAME_MAX) errors.name = `O nome tem no máximo ${PLAN_NAME_MAX} caracteres.`;

  if (form.description.trim().length > PLAN_DESCRIPTION_MAX) {
    errors.description = `A descrição tem no máximo ${PLAN_DESCRIPTION_MAX} caracteres.`;
  }

  const price = form.priceEuros.trim();
  const cents = price ? eurosInputToCents(price) : null;
  if (!price) errors.priceEuros = "Indica o preço.";
  else if (cents === null) errors.priceEuros = "Preço inválido. Usa o formato euros (ex.: 25,00).";
  else if (cents > PLAN_AMOUNT_CENTS_MAX) errors.priceEuros = "O preço máximo é 100 000,00 €.";

  const dueDay = Number(form.dueDay);
  if (!form.dueDay.trim() || !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 28) {
    errors.dueDay = "Indica um dia de vencimento entre 1 e 28.";
  }

  const order = form.sortOrder.trim();
  const sortOrder = Number(order);
  if (order && (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > PLAN_SORT_ORDER_MAX)) {
    errors.sortOrder = `Indica um número inteiro entre 0 e ${PLAN_SORT_ORDER_MAX}.`;
  }
  return errors;
}

/** AdminUpdateEnrollmentDto: name 2–120, email ≤ 254, phone ≤ 40 (PT/intl), message ≤ 2000. */
export function enrollmentEditErrors(form: {
  name: string;
  email: string;
  phone: string;
  message: string;
}): FieldErrors {
  const errors: FieldErrors = {};
  const name = form.name.trim();
  if (!name) errors.name = "Indica o nome.";
  else if (name.length < 2) errors.name = "O nome tem de ter pelo menos 2 caracteres.";
  else if (name.length > 120) errors.name = "O nome tem no máximo 120 caracteres.";

  const email = form.email.trim();
  if (!email) errors.email = "Indica o email.";
  else if (email.length > 254 || !isPlausibleEmail(email)) {
    errors.email = "Email inválido. Exemplo: nome@clube.pt.";
  }

  if (form.phone.trim() && !isValidPhone(form.phone)) errors.phone = INVALID_PHONE_MESSAGE;

  if (form.message.trim().length > 2000) {
    errors.message = "A mensagem tem no máximo 2000 caracteres.";
  }
  return errors;
}

export const ENROLLMENT_API_FIELDS: readonly ApiFieldRule[] = [
  ["email", /email/i],
  ["phone", /telefone|telemóvel|n[uú]mero/i],
  ["name", /nome/i],
];

/** UpdatePageContentDto: title ≤ 200 (required here), intro ≤ 2000, SEO title ≤ 200, SEO text ≤ 500. */
export function pageContentErrors(form: {
  title: string;
  intro: string;
  seoTitle: string;
  seoDescription: string;
}): FieldErrors {
  const errors: FieldErrors = {};
  const title = form.title.trim();
  if (!title) errors.title = "Indica o título da página.";
  else if (title.length > 200) errors.title = "O título tem no máximo 200 caracteres.";
  if (form.intro.trim().length > 2000) {
    errors.intro = "A introdução tem no máximo 2000 caracteres.";
  }
  if (form.seoTitle.trim().length > 200) {
    errors.seoTitle = "O título para motores de pesquisa tem no máximo 200 caracteres.";
  }
  if (form.seoDescription.trim().length > 500) {
    errors.seoDescription = "A descrição para motores de pesquisa tem no máximo 500 caracteres.";
  }
  return errors;
}

const HREF_HELP = "Usa um caminho do site começado por / (ex.: /contactos) ou um endereço https://.";

/**
 * Página inicial: the buttons' links must be a site path or an http(s) URL (the API refuses
 * anything else). The secondary button only shows with a link, so text without a link is an
 * error. «O clube» fields cannot be invalid here: inputs cap their length, the icon is a
 * radiogroup and blank texts fall back to the originals.
 */
export function homeFieldErrors(fields: {
  ctaPrimaryHref: string;
  ctaSecondaryLabel: string;
  ctaSecondaryHref: string;
}): FieldErrors {
  const errors: FieldErrors = {};
  const primary = fields.ctaPrimaryHref.trim();
  if (!primary) errors.ctaPrimaryHref = "Indica para onde leva o botão principal (ex.: /contactos).";
  else if (!isSafeHref(primary)) errors.ctaPrimaryHref = `Link inválido. ${HREF_HELP}`;

  const secondary = fields.ctaSecondaryHref.trim();
  if (secondary && !isSafeHref(secondary)) {
    errors.ctaSecondaryHref = `Link inválido. ${HREF_HELP}`;
  } else if (!secondary && fields.ctaSecondaryLabel.trim()) {
    errors.ctaSecondaryHref = "Indica para onde leva o botão secundário, ou apaga o texto do botão.";
  }
  return errors;
}

/** AssistantQueryDto: 2 to 500 characters (the API answers the same in pt-PT). */
export const ASSISTANT_QUESTION_MIN = 2;
export const ASSISTANT_QUESTION_MAX = 500;

export function assistantQuestionError(text: string): string | null {
  const question = text.trim();
  if (!question) return "Escreve a tua pergunta.";
  if (question.length < ASSISTANT_QUESTION_MIN) {
    return `A pergunta deve ter pelo menos ${ASSISTANT_QUESTION_MIN} caracteres.`;
  }
  if (question.length > ASSISTANT_QUESTION_MAX) {
    return `A pergunta não pode exceder ${ASSISTANT_QUESTION_MAX} caracteres.`;
  }
  return null;
}

export const HOME_API_FIELDS: readonly ApiFieldRule[] = [
  ["ctaPrimaryHref", /botão principal/i],
  ["ctaSecondaryHref", /botão secundário/i],
];
