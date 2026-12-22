/**
 * Editable emails («Emails» in the backoffice): which emails exist, their variables, their
 * default content (today's wording) and the validation shared by the API and the editor.
 *
 * Content is a list of blocks, never raw HTML. Inline formatting in text blocks is a tiny
 * subset: **negrito**, *itálico*, __sublinhado__ and [texto](https://… ou {variável de link}).
 * Marcadores simples no textarea (sem TipTap). The API
 * renders it to email HTML with every value escaped.
 */
import { getBrandConfig } from "./brand";

export const EMAIL_TEMPLATE_KEYS = [
  "payment_receipt",
  "payment_receipt_grouped",
  "payment_before_due",
  "payment_overdue",
  "enrollment_received",
  "password_reset",
  "account_created",
  "account_password_reset",
  "athlete_welcome",
  "notification",
  "two_factor_code",
] as const;

export type EmailTemplateKey = (typeof EMAIL_TEMPLATE_KEYS)[number];

export function isEmailTemplateKey(value: unknown): value is EmailTemplateKey {
  return typeof value === "string" && (EMAIL_TEMPLATE_KEYS as readonly string[]).includes(value);
}

export type EmailTemplateGroup = "payments" | "enrollments" | "account" | "notices";

export const EMAIL_TEMPLATE_GROUPS: ReadonlyArray<{ key: EmailTemplateGroup; label: string }> = [
  { key: "payments", label: "Pagamentos" },
  { key: "enrollments", label: "Inscrições" },
  { key: "account", label: "Conta" },
  { key: "notices", label: "Avisos" },
];

export type EmailBlockType = "heading" | "paragraph" | "image" | "button" | "divider" | "callout";

export type EmailBlock =
  | { id?: string; type: "heading"; text: string }
  | { id?: string; type: "paragraph"; text: string }
  | { id?: string; type: "image"; key: string; alt: string; maxWidth: number }
  | { id?: string; type: "button"; label: string; href: string }
  | { id?: string; type: "divider" }
  | { id?: string; type: "callout"; text: string };

export const EMAIL_BLOCK_LABEL: Record<EmailBlockType, string> = {
  heading: "Título",
  paragraph: "Parágrafo",
  image: "Imagem",
  button: "Botão",
  divider: "Separador",
  callout: "Caixa de destaque",
};

export type EmailTemplateContent = {
  subject: string;
  preheader: string;
  blocks: EmailBlock[];
  signature: string;
};

export type EmailVariable = {
  key: string;
  label: string;
  /** Value used in the preview and in «Enviar teste para mim». */
  sample: string;
  /** The value is a URL: allowed as the target of a button or a link. */
  link?: boolean;
};

export type EmailTemplateDefinition = {
  key: EmailTemplateKey;
  group: EmailTemplateGroup;
  label: string;
  /** When it is sent and to whom, shown in the list. */
  description: string;
  /** Optional emails can be switched off; account and transactional ones cannot. */
  optional: boolean;
  variables: readonly EmailVariable[];
  /** Variables the email cannot work without (e.g. the reset link). */
  required: readonly string[];
  defaults: EmailTemplateContent;
};

const BRAND = getBrandConfig();
const SITE_URL = BRAND.siteUrlExample;

export const DEFAULT_EMAIL_SIGNATURE = `Cumprimentos,\n${BRAND.clubName}`;
export const DEFAULT_CLUB_NAME = BRAND.clubName;

const CLUB: EmailVariable = { key: "clube", label: "Nome do clube", sample: DEFAULT_CLUB_NAME };
const SITE: EmailVariable = {
  key: "link_site",
  label: "Endereço do site",
  sample: SITE_URL,
  link: true,
};

const PAYMENT_VARS: EmailVariable[] = [
  { key: "nome", label: "Nome do atleta", sample: "Vitor Hugo" },
  { key: "tipo", label: "Tipo (mensalidade, quota, inscrição)", sample: "mensalidade" },
  { key: "plano", label: "Plano", sample: "Mensalidade" },
  { key: "periodo", label: "Período", sample: "dezembro de 2026" },
  { key: "referencia", label: "Referência (plano e período)", sample: "Mensalidade, período dezembro de 2026" },
  { key: "valor", label: "Valor em dívida", sample: "35,00 €" },
  { key: "vencimento", label: "Data de vencimento", sample: "08/12/2026" },
  CLUB,
  SITE,
];

const para = (text: string): EmailBlock => ({ type: "paragraph", text });

export const EMAIL_TEMPLATE_DEFINITIONS: readonly EmailTemplateDefinition[] = [
  {
    key: "payment_receipt",
    group: "payments",
    label: "Recibo de pagamento",
    description: "Enviado ao atleta ou sócio quando um pagamento é registado.",
    optional: true,
    variables: [
      ...PAYMENT_VARS.filter((v) => v.key !== "valor"),
      { key: "valor_pago", label: "Valor pago", sample: "35,00 €" },
      { key: "valor_em_falta", label: "Valor em falta", sample: "0,00 €" },
      {
        key: "situacao",
        label: "Situação da cobrança",
        sample: "A cobrança encontra-se totalmente regularizada.",
      },
    ],
    required: [],
    defaults: {
      subject: "Recibo de pagamento - {plano} ({periodo})",
      preheader: "Confirmamos a receção do pagamento de {valor_pago}.",
      blocks: [
        para("Olá {nome},"),
        para("Confirmamos a receção do pagamento de {valor_pago} referente à sua {tipo} de {periodo}."),
        para("{situacao}"),
      ],
      signature: DEFAULT_EMAIL_SIGNATURE,
    },
  },
  {
    key: "payment_receipt_grouped",
    group: "payments",
    label: "Recibo de pagamento (várias cobranças)",
    description: "Enviado quando um único pagamento cobre várias cobranças.",
    optional: true,
    variables: [
      { key: "nome", label: "Nome do atleta", sample: "Vitor Hugo" },
      { key: "valor_pago", label: "Valor pago", sample: "60,00 €" },
      {
        key: "detalhe",
        label: "Distribuição do pagamento",
        sample: "- Inscrição: 25,00 €\n- Mensalidade de dezembro de 2026: 35,00 €",
      },
      {
        key: "situacao",
        label: "Situação das cobranças",
        sample: "As cobranças abrangidas encontram-se totalmente regularizadas.",
      },
      CLUB,
      SITE,
    ],
    required: [],
    defaults: {
      subject: "Recibo de pagamento - {clube}",
      preheader: "Confirmamos a receção do pagamento de {valor_pago}.",
      blocks: [
        para("Olá {nome},"),
        para("Confirmamos a receção do pagamento de {valor_pago}, distribuído da seguinte forma:"),
        { type: "callout", text: "{detalhe}" },
        para("{situacao}"),
      ],
      signature: DEFAULT_EMAIL_SIGNATURE,
    },
  },
  {
    key: "payment_before_due",
    group: "payments",
    label: "Lembrete antes do vencimento",
    description: "Enviado antes da data de vencimento de uma cobrança por pagar.",
    optional: true,
    variables: PAYMENT_VARS,
    required: [],
    defaults: {
      subject: "Lembrete: {tipo} com vencimento a {vencimento}",
      preheader: "A sua {tipo} no valor de {valor} vence a {vencimento}.",
      blocks: [
        para("Olá {nome},"),
        para("Lembramos que a sua {tipo} referente a {periodo} no valor de {valor} vence a {vencimento}."),
        para("Se já efetuou o pagamento, por favor ignore esta mensagem."),
      ],
      signature: DEFAULT_EMAIL_SIGNATURE,
    },
  },
  {
    key: "payment_overdue",
    group: "payments",
    label: "Pagamento em atraso",
    description: "Enviado quando uma cobrança passa da data de vencimento sem estar paga.",
    optional: true,
    variables: PAYMENT_VARS,
    required: [],
    defaults: {
      subject: "Pagamento em atraso: {tipo} de {periodo}",
      preheader: "A sua {tipo} no valor de {valor} está em atraso desde {vencimento}.",
      blocks: [
        para("Olá {nome},"),
        para("A sua {tipo} referente a {periodo} no valor de {valor} está em atraso desde {vencimento}."),
        para(
          "Por favor regularize o pagamento junto da {clube}. Se já efetuou o pagamento, por favor ignore esta mensagem.",
        ),
      ],
      signature: DEFAULT_EMAIL_SIGNATURE,
    },
  },
  {
    key: "enrollment_received",
    group: "enrollments",
    label: "Novo pedido de inscrição",
    description: "Enviado ao clube quando alguém faz um pedido de inscrição no site.",
    optional: false,
    variables: [
      { key: "nome", label: "Nome", sample: "Rui Costa" },
      { key: "email", label: "Email", sample: "rui@exemplo.pt" },
      {
        key: "email_mailto",
        label: "Ligação mailto do email",
        sample: "mailto:rui@exemplo.pt",
        link: true,
      },
      { key: "telefone", label: "Telefone", sample: "912 345 678" },
      {
        key: "telefone_tel",
        label: "Ligação tel do telefone",
        sample: "tel:912345678",
        link: true,
      },
      { key: "mensagem", label: "Mensagem", sample: "Gostava de experimentar o boxe." },
      { key: "consentimento", label: "Consentimento de privacidade", sample: "Sim" },
      {
        key: "link_inscricoes",
        label: "Endereço da página Inscrições",
        sample: `${SITE_URL}/admin/enrollments`,
        link: true,
      },
      CLUB,
      SITE,
    ],
    required: ["nome", "email"],
    defaults: {
      subject: "Nova inscrição: {nome}",
      preheader: "Novo pedido de inscrição de {nome}.",
      blocks: [
        para("Recebemos um novo pedido de inscrição no site."),
        {
          type: "callout",
          text:
            "**Nome:** {nome}\n" +
            "**Email:** [{email}]({email_mailto})\n" +
            "**Telefone:** [{telefone}]({telefone_tel})\n" +
            "**Mensagem:** {mensagem}\n" +
            "**Consentimento de privacidade:** {consentimento}",
        },
        { type: "button", label: "Ver inscrições", href: "{link_inscricoes}" },
      ],
      signature: DEFAULT_EMAIL_SIGNATURE,
    },
  },
  {
    key: "password_reset",
    group: "account",
    label: "Repor palavra-passe",
    description: "Enviado quando alguém usa «Esqueci-me da palavra-passe» no backoffice.",
    optional: false,
    variables: [
      { key: "nome", label: "Nome", sample: "Marta Sousa" },
      { key: "link", label: "Ligação para repor a palavra-passe", sample: `${SITE_URL}/admin/reset-password?token=exemplo`, link: true },
      CLUB,
      SITE,
    ],
    required: ["link"],
    defaults: {
      subject: "Repor palavra-passe — {clube}",
      preheader: "Pedido para repor a palavra-passe da tua conta.",
      blocks: [
        para("Olá {nome},"),
        para("Recebemos um pedido para repor a palavra-passe da tua conta no backoffice do {clube}."),
        para("Se foste tu, usa o botão abaixo (a ligação é válida durante cerca de uma hora)."),
        { type: "button", label: "Repor palavra-passe", href: "{link}" },
        para("Se não pediste esta alteração, podes ignorar este email."),
      ],
      signature: DEFAULT_EMAIL_SIGNATURE,
    },
  },
  {
    key: "account_created",
    group: "account",
    label: "Conta criada",
    description: "Enviado com a palavra-passe temporária quando um Super Admin cria uma conta.",
    optional: false,
    variables: [
      { key: "nome", label: "Nome", sample: "Marta Sousa" },
      { key: "email", label: "Email da conta", sample: "marta@exemplo.pt" },
      { key: "palavra_passe", label: "Palavra-passe temporária", sample: "Exemplo-Temporaria-42" },
      { key: "link", label: "Ligação de entrada no backoffice", sample: `${SITE_URL}/admin/login`, link: true },
      CLUB,
      SITE,
    ],
    required: ["palavra_passe"],
    defaults: {
      subject: "A tua conta {clube}",
      preheader: "Foi criada uma conta para ti no backoffice.",
      blocks: [
        para("Olá {nome},"),
        para("Foi criada uma conta para ti no backoffice do {clube}."),
        { type: "callout", text: "**Email:** {email}\n**Palavra-passe temporária:** {palavra_passe}" },
        para("No primeiro acesso vais ter de escolher uma nova palavra-passe."),
        { type: "button", label: "Entrar no backoffice", href: "{link}" },
      ],
      signature: DEFAULT_EMAIL_SIGNATURE,
    },
  },
  {
    key: "athlete_welcome",
    group: "enrollments",
    label: "Boas-vindas ao clube",
    description: "Enviado ao atleta quando é criado no backoffice (se a opção estiver ativa).",
    optional: true,
    variables: [
      { key: "nome", label: "Nome do atleta", sample: "Rui Costa" },
      { key: "modalidades", label: "Modalidades", sample: "Boxe, Jiu-jitsu" },
      { key: "resumo", label: "Resumo do primeiro pagamento", sample: "Foi registada a mensalidade deste mês. A taxa de inscrição ficará por regularizar no clube." },
      CLUB,
      SITE,
    ],
    required: ["nome"],
    defaults: {
      subject: "Bem-vindo/a ao {clube}",
      preheader: "Ficámos contentes por te ter connosco.",
      blocks: [
        para("Olá {nome},"),
        para("Damos-te as boas-vindas ao **{clube}**! Ficámos muito contentes por teres decidido treinar connosco."),
        {
          type: "callout",
          text: "**Modalidades:** {modalidades}\n**Sobre os pagamentos:** {resumo}",
        },
        para("Se tiveres alguma dúvida, responde a este email ou fala connosco no treino."),
        { type: "button", label: "Visitar o site", href: "{link_site}" },
      ],
      signature: DEFAULT_EMAIL_SIGNATURE,
    },
  },
  {
    key: "account_password_reset",
    group: "account",
    label: "Palavra-passe reposta",
    description: "Enviado com uma nova palavra-passe temporária quando um Super Admin a repõe.",
    optional: false,
    variables: [
      { key: "nome", label: "Nome", sample: "Marta Sousa" },
      { key: "email", label: "Email da conta", sample: "marta@exemplo.pt" },
      { key: "palavra_passe", label: "Palavra-passe temporária", sample: "Exemplo-Temporaria-42" },
      { key: "link", label: "Ligação de entrada no backoffice", sample: `${SITE_URL}/admin/login`, link: true },
      CLUB,
      SITE,
    ],
    required: ["palavra_passe"],
    defaults: {
      subject: "Palavra-passe reposta — {clube}",
      preheader: "A palavra-passe da tua conta foi reposta.",
      blocks: [
        para("Olá {nome},"),
        para("A palavra-passe da tua conta no backoffice do {clube} foi reposta."),
        { type: "callout", text: "**Email:** {email}\n**Palavra-passe temporária:** {palavra_passe}" },
        para("No próximo acesso vais ter de escolher uma nova palavra-passe."),
        { type: "button", label: "Entrar no backoffice", href: "{link}" },
      ],
      signature: DEFAULT_EMAIL_SIGNATURE,
    },
  },
  {
    key: "two_factor_code",
    group: "account",
    label: "Código de acesso por email",
    description:
      "Enviado quando alguém escolhe «Receber código por email» no segundo fator do backoffice (entrada ou ativação).",
    optional: false,
    variables: [
      { key: "nome", label: "Nome", sample: "Marta Sousa" },
      { key: "codigo", label: "Código de 6 dígitos", sample: "482913" },
      { key: "minutos", label: "Minutos de validade", sample: "5" },
      CLUB,
      SITE,
    ],
    required: ["codigo"],
    defaults: {
      subject: "Código de acesso — {clube}",
      preheader: "O teu código de acesso ao backoffice.",
      blocks: [
        para("Olá {nome},"),
        para("Usa este código para entrares no backoffice do {clube}:"),
        { type: "callout", text: "**{codigo}**" },
        para("O código é válido durante {minutos} minutos e só funciona uma vez."),
        para("Se não foste tu, ignora este email e muda a tua palavra-passe: alguém sabe-a."),
      ],
      signature: DEFAULT_EMAIL_SIGNATURE,
    },
  },
  {
    key: "notification",
    group: "notices",
    label: "Notificação",
    description:
      "Moldura dos emails de «Enviar notificação». O assunto e a mensagem são os que escreves no envio.",
    optional: false,
    variables: [
      { key: "assunto", label: "Assunto escrito no envio", sample: "Treino de sábado cancelado" },
      {
        key: "mensagem",
        label: "Mensagem escrita no envio",
        sample: `Olá Vitor Hugo,\n\nO treino de sábado foi cancelado.\n\nObrigado,\n${BRAND.clubName}`,
      },
      CLUB,
      SITE,
    ],
    required: ["assunto", "mensagem"],
    defaults: {
      subject: "{assunto}",
      preheader: "",
      blocks: [para("{mensagem}")],
      // The admin's message already ends with its own sign-off.
      signature: "",
    },
  },
];

export function emailTemplateDefinition(key: string): EmailTemplateDefinition | undefined {
  return EMAIL_TEMPLATE_DEFINITIONS.find((d) => d.key === key);
}

/** Sample values for the preview / test email. */
export function emailSampleVariables(key: EmailTemplateKey): Record<string, string> {
  const def = emailTemplateDefinition(key);
  return Object.fromEntries((def?.variables ?? []).map((v) => [v.key, v.sample]));
}

/** Deep copy of the default content, safe to edit. */
export function defaultEmailContent(key: EmailTemplateKey): EmailTemplateContent {
  const def = emailTemplateDefinition(key);
  if (!def) throw new Error(`Modelo de email desconhecido: ${key}`);
  return JSON.parse(JSON.stringify(def.defaults)) as EmailTemplateContent;
}

// ---------------------------------------------------------------- inline format

export type InlineNode =
  | { kind: "text"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "italic"; text: string }
  | { kind: "underline"; text: string }
  | { kind: "link"; text: string; target: string };

const INLINE_RE =
  /\[([^\]\n]{1,200})\]\(([^)\s]{1,2000})\)|\*\*([^*\n]+?)\*\*|__([^_\n]+?)__|\*([^*\n]+?)\*/g;

/**
 * Tokens of the inline subset. The text inside each token still has its {variables}: they
 * are replaced (and escaped) only when rendering, so a value can never add formatting.
 */
export function parseInline(text: string): InlineNode[] {
  const out: InlineNode[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE_RE)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ kind: "text", text: text.slice(last, at) });
    if (m[1] !== undefined) out.push({ kind: "link", text: m[1], target: m[2] });
    else if (m[3] !== undefined) out.push({ kind: "bold", text: m[3] });
    else if (m[4] !== undefined) out.push({ kind: "underline", text: m[4] });
    else out.push({ kind: "italic", text: m[5] });
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

const VAR_RE = /\{([a-z_]+)\}/g;
const SINGLE_VAR_RE = /^\{([a-z_]+)\}$/;

export function emailVariablesIn(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(VAR_RE)) if (!out.includes(m[1])) out.push(m[1]);
  return out;
}

/** "{link}" → "link"; anything else → null. */
export function linkVariableName(target: string): string | null {
  return SINGLE_VAR_RE.exec(target.trim())?.[1] ?? null;
}

// eslint-disable-next-line no-control-regex
const UNSAFE_URL_CHARS = /[\s\u0000-\u001f\u007f\\"'<>]/;

/** A link an admin may type in an email: https, mailto or tel only. */
export function isSafeEmailLink(value: string): boolean {
  if (!value || value.length > 2000 || UNSAFE_URL_CHARS.test(value)) return false;
  if (/^mailto:[^@\s]+@[^@\s]+$/i.test(value)) return true;
  if (/^tel:\+?[\d-]{3,20}$/i.test(value)) return true;
  if (!/^https:\/\//i.test(value)) return false;
  try {
    return new URL(value).hostname.length > 0;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- validation

export const EMAIL_LIMITS = {
  subject: 200,
  preheader: 200,
  signature: 500,
  blocks: 40,
  heading: 200,
  paragraph: 5000,
  callout: 2000,
  buttonLabel: 60,
  alt: 200,
  minImageWidth: 80,
  maxImageWidth: 600,
} as const;

const MEDIA_KEY_SHAPE = /^[a-z]+\/[A-Za-z0-9._-]+$/;

export type EmailValidation = { content: EmailTemplateContent; errors: string[] };

const str = (v: unknown) => (typeof v === "string" ? v : "");
// eslint-disable-next-line no-control-regex
const stripControl = (v: string) => v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\r\n?/g, "\n");

/** Normalise one untrusted block; unknown fields are dropped. Null when the type is unknown. */
function normaliseBlock(raw: unknown): EmailBlock | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Record<string, unknown>;
  const id = typeof b.id === "string" && /^[\w-]{1,40}$/.test(b.id) ? b.id : undefined;
  const base = id ? { id } : {};
  switch (b.type) {
    case "heading":
      return { ...base, type: "heading", text: stripControl(str(b.text)).replace(/\n/g, " ").trim() };
    case "paragraph":
      return { ...base, type: "paragraph", text: stripControl(str(b.text)).trim() };
    case "callout":
      return { ...base, type: "callout", text: stripControl(str(b.text)).trim() };
    case "image": {
      const width = Number(b.maxWidth);
      return {
        ...base,
        type: "image",
        key: str(b.key).trim(),
        alt: stripControl(str(b.alt)).replace(/\n/g, " ").trim(),
        maxWidth: Number.isFinite(width) ? Math.round(width) : EMAIL_LIMITS.maxImageWidth,
      };
    }
    case "button":
      return {
        ...base,
        type: "button",
        label: stripControl(str(b.label)).replace(/\n/g, " ").trim(),
        href: str(b.href).trim(),
      };
    case "divider":
      return { ...base, type: "divider" };
    default:
      return null;
  }
}

function blockTexts(block: EmailBlock): string[] {
  switch (block.type) {
    case "heading":
    case "paragraph":
    case "callout":
      return [block.text];
    case "image":
      return [block.alt];
    case "button":
      return [block.label, block.href];
    default:
      return [];
  }
}

const list = (names: string[]) => names.map((n) => `{${n}}`).join(", ");

/**
 * Validate and normalise an edited template. Errors are pt-PT sentences for the admin.
 * Checks: lengths, block shapes, images (key + alt), links (https / mailto / tel or a link
 * variable of this email), unknown variables and required variables.
 */
export function validateEmailTemplate(key: EmailTemplateKey, input: unknown): EmailValidation {
  const def = emailTemplateDefinition(key);
  const errors: string[] = [];
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const content: EmailTemplateContent = {
    subject: stripControl(str(raw.subject)).replace(/\n/g, " ").trim(),
    preheader: stripControl(str(raw.preheader)).replace(/\n/g, " ").trim(),
    signature: stripControl(str(raw.signature)).trim(),
    blocks: [],
  };
  if (!def) return { content, errors: ["Modelo de email desconhecido."] };

  if (!content.subject) errors.push("Escreve o assunto.");
  if (content.subject.length > EMAIL_LIMITS.subject) {
    errors.push(`O assunto tem mais de ${EMAIL_LIMITS.subject} caracteres.`);
  }
  if (content.preheader.length > EMAIL_LIMITS.preheader) {
    errors.push(`O texto de pré-visualização tem mais de ${EMAIL_LIMITS.preheader} caracteres.`);
  }
  if (content.signature.length > EMAIL_LIMITS.signature) {
    errors.push(`A assinatura tem mais de ${EMAIL_LIMITS.signature} caracteres.`);
  }

  const rawBlocks = Array.isArray(raw.blocks) ? raw.blocks : [];
  if (rawBlocks.length === 0) errors.push("Adiciona pelo menos um bloco.");
  if (rawBlocks.length > EMAIL_LIMITS.blocks) {
    errors.push(`Um email pode ter no máximo ${EMAIL_LIMITS.blocks} blocos.`);
  }

  const known = def.variables.map((v) => v.key);
  const linkVars = def.variables.filter((v) => v.link).map((v) => v.key);

  rawBlocks.slice(0, EMAIL_LIMITS.blocks).forEach((rb, i) => {
    const n = i + 1;
    const block = normaliseBlock(rb);
    if (!block) {
      errors.push(`O bloco ${n} não é de um tipo suportado.`);
      return;
    }
    content.blocks.push(block);
    const label = EMAIL_BLOCK_LABEL[block.type];
    if (block.type === "heading" || block.type === "paragraph" || block.type === "callout") {
      const max = EMAIL_LIMITS[block.type];
      if (!block.text) errors.push(`O bloco ${n} (${label}) está vazio.`);
      if (block.text.length > max) errors.push(`O bloco ${n} (${label}) tem mais de ${max} caracteres.`);
      for (const node of parseInline(block.text)) {
        if (node.kind !== "link") continue;
        const v = linkVariableName(node.target);
        if (v) {
          if (!linkVars.includes(v)) {
            errors.push(`A ligação «${node.text}» no bloco ${n} usa {${v}}, que não é um endereço neste email.`);
          }
        } else if (!isSafeEmailLink(node.target)) {
          errors.push(`A ligação «${node.text}» no bloco ${n} tem de começar por https://, mailto: ou tel:.`);
        }
      }
    } else if (block.type === "image") {
      if (!MEDIA_KEY_SHAPE.test(block.key) || block.key.includes("..")) {
        errors.push(`O bloco ${n} (Imagem) não tem uma imagem carregada.`);
      }
      if (!block.alt) errors.push(`Escreve o texto alternativo da imagem no bloco ${n}.`);
      if (block.alt.length > EMAIL_LIMITS.alt) {
        errors.push(`O texto alternativo do bloco ${n} tem mais de ${EMAIL_LIMITS.alt} caracteres.`);
      }
      if (block.maxWidth < EMAIL_LIMITS.minImageWidth || block.maxWidth > EMAIL_LIMITS.maxImageWidth) {
        errors.push(
          `A largura da imagem no bloco ${n} tem de estar entre ${EMAIL_LIMITS.minImageWidth} e ${EMAIL_LIMITS.maxImageWidth} píxeis.`,
        );
      }
    } else if (block.type === "button") {
      if (!block.label) errors.push(`Escreve o texto do botão no bloco ${n}.`);
      if (block.label.length > EMAIL_LIMITS.buttonLabel) {
        errors.push(`O texto do botão no bloco ${n} tem mais de ${EMAIL_LIMITS.buttonLabel} caracteres.`);
      }
      const v = linkVariableName(block.href);
      if (v) {
        if (!linkVars.includes(v)) {
          errors.push(
            linkVars.length
              ? `O botão do bloco ${n} só pode abrir ${list(linkVars)} ou um endereço https://.`
              : `O botão do bloco ${n} tem de abrir um endereço https://.`,
          );
        }
      } else if (!isSafeEmailLink(block.href)) {
        errors.push(
          linkVars.length
            ? `Escolhe o link do botão no bloco ${n}: ${list(linkVars)} ou um endereço https://.`
            : `O botão do bloco ${n} tem de abrir um endereço https://, mailto: ou tel:.`,
        );
      }
    }
  });

  const texts = [
    content.subject,
    content.preheader,
    content.signature,
    ...content.blocks.flatMap(blockTexts),
  ];
  const used = new Set(texts.flatMap(emailVariablesIn));
  const unknown = [...used].filter((v) => !known.includes(v));
  if (unknown.length) {
    errors.push(
      `${unknown.length === 1 ? "Variável desconhecida" : "Variáveis desconhecidas"} neste email: ${list(unknown)}. Podes usar: ${list(known)}.`,
    );
  }
  const missing = def.required.filter((v) => !used.has(v));
  if (missing.length) {
    errors.push(
      `${missing.length === 1 ? "Este email precisa da variável" : "Este email precisa das variáveis"} ${list(missing)}.`,
    );
  }
  return { content, errors };
}

// ---------------------------------------------------------------- layout

export type EmailLayoutTheme = "light" | "dark";
export type EmailLayoutAlign = "left" | "center" | "right";
export type EmailLayoutLogoSize = "small" | "medium" | "large";
export type EmailLayoutTextAlign = "left" | "center";

export type EmailLayoutInput = {
  logoKey: string | null;
  headerImageKey: string | null;
  primaryColor: string;
  footerText: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  websiteUrl: string | null;
  whatsappNumber: string | null;
  legalNote: string | null;
  theme: EmailLayoutTheme;
  logoPosition: EmailLayoutAlign;
  logoSize: EmailLayoutLogoSize;
  footerImageKey: string | null;
  footerImagePosition: EmailLayoutAlign;
  footerImageLinkUrl: string | null;
  textAlign: EmailLayoutTextAlign;
  signature: string;
};

export const DEFAULT_EMAIL_PRIMARY_COLOR = "#e11d2e";

export const DEFAULT_EMAIL_LAYOUT: EmailLayoutInput = {
  logoKey: null,
  headerImageKey: null,
  primaryColor: DEFAULT_EMAIL_PRIMARY_COLOR,
  footerText: null,
  instagramUrl: null,
  facebookUrl: null,
  websiteUrl: null,
  whatsappNumber: null,
  legalNote: null,
  theme: "light",
  logoPosition: "center",
  logoSize: "medium",
  footerImageKey: null,
  footerImagePosition: "center",
  footerImageLinkUrl: null,
  textAlign: "left",
  signature: DEFAULT_EMAIL_SIGNATURE,
};
/** WCAG AA for normal text: white button text on the primary colour. */
export const EMAIL_MIN_CONTRAST = 4.5;

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** Contrast ratio of white text on a "#rrggbb" colour (1–21). */
export function contrastWithWhite(hex: string): number {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return 1;
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => channel(parseInt(h, 16)));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (lum + 0.05);
}

export function formatContrast(ratio: number): string {
  return `${ratio.toFixed(1).replace(".", ",")}:1`;
}

const optText = (v: unknown, max: number, name: string, errors: string[]): string | null => {
  const t = stripControl(str(v)).trim();
  if (t.length > max) errors.push(`${name} tem mais de ${max} caracteres.`);
  return t || null;
};

const optHttps = (v: unknown, name: string, errors: string[]): string | null => {
  const t = str(v).trim();
  if (!t) return null;
  if (!/^https:\/\//i.test(t) || !isSafeEmailLink(t)) {
    errors.push(`${name} tem de ser um endereço completo a começar por https://.`);
  }
  return t;
};

const optKey = (v: unknown, name: string, errors: string[]): string | null => {
  const t = str(v).trim();
  if (!t) return null;
  if (!MEDIA_KEY_SHAPE.test(t) || t.includes("..")) errors.push(`${name}: carrega a imagem outra vez.`);
  return t;
};

function optEnum<T extends string>(v: unknown, allowed: readonly T[], name: string, errors: string[], fallback: T): T {
  const t = str(v).trim().toLowerCase() as T;
  if (!t) return fallback;
  if (!(allowed as readonly string[]).includes(t)) {
    errors.push(`${name}: escolhe uma das opções válidas.`);
    return fallback;
  }
  return t;
};

const ALLOWED_TAGS = new Set(["b", "strong", "i", "em", "u", "a", "ul", "ol", "li", "p", "br"]);

/** Allowlist for rare HTML fragments (strips script, style and event handlers). */
export function sanitizeEmailHtml(html: string): string {
  let s = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");
  s = s.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  s = s.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_m, attrs: string, inner: string) => {
    const href = /href\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    const raw = (href?.[2] ?? href?.[3] ?? href?.[4] ?? "").trim();
    if (!raw || (!/^https:\/\//i.test(raw) && !/^mailto:/i.test(raw))) return inner;
    return `<a href="${raw.replace(/"/g, "&quot;")}">${inner}</a>`;
  });
  return s.replace(/<\/?([a-z][a-z0-9]*)\b[^>]*>/gi, (full, tag: string) => {
    const name = tag.toLowerCase();
    if (!ALLOWED_TAGS.has(name)) return "";
    if (name === "br") return "<br>";
    if (name === "a") return full;
    return full.startsWith("</") ? `</${name}>` : `<${name}>`;
  });
}

export function validateEmailLayout(input: unknown): { layout: EmailLayoutInput; errors: string[] } {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const errors: string[] = [];
  let color = str(raw.primaryColor).trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(color)) color = `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}`;
  if (!/^#[0-9a-f]{6}$/.test(color)) {
    errors.push("A cor principal tem de estar no formato #RRGGBB (por exemplo #e11d2e).");
  } else {
    const ratio = contrastWithWhite(color);
    if (ratio < EMAIL_MIN_CONTRAST) {
      errors.push(
        `A cor principal tem pouco contraste com o texto branco dos botões (${formatContrast(ratio)}). Escolhe uma cor mais escura (mínimo ${formatContrast(EMAIL_MIN_CONTRAST)}).`,
      );
    }
  }
  const whatsapp = str(raw.whatsappNumber).replace(/[^\d+]/g, "");
  if (whatsapp && !/^\+?\d{9,15}$/.test(whatsapp)) {
    errors.push("O número de WhatsApp tem de ter entre 9 e 15 algarismos.");
  }
  const layout: EmailLayoutInput = {
    logoKey: optKey(raw.logoKey, "Logótipo", errors),
    headerImageKey: optKey(raw.headerImageKey, "Imagem de cabeçalho", errors),
    primaryColor: color,
    footerText: optText(raw.footerText, 500, "O rodapé", errors),
    instagramUrl: optHttps(raw.instagramUrl, "O Instagram", errors),
    facebookUrl: optHttps(raw.facebookUrl, "O Facebook", errors),
    websiteUrl: optHttps(raw.websiteUrl, "O site", errors),
    whatsappNumber: whatsapp || null,
    legalNote: optText(raw.legalNote, 500, "A nota legal", errors),
    theme: optEnum(raw.theme, ["light", "dark"] as const, "O tema", errors, "light"),
    logoPosition: optEnum(raw.logoPosition, ["left", "center", "right"] as const, "A posição do logótipo", errors, "center"),
    logoSize: optEnum(raw.logoSize, ["small", "medium", "large"] as const, "O tamanho do logótipo", errors, "medium"),
    footerImageKey: optKey(raw.footerImageKey, "Imagem do rodapé", errors),
    footerImagePosition: optEnum(
      raw.footerImagePosition,
      ["left", "center", "right"] as const,
      "A posição da imagem do rodapé",
      errors,
      "center",
    ),
    footerImageLinkUrl: optHttps(raw.footerImageLinkUrl, "A ligação da imagem do rodapé", errors),
    textAlign: optEnum(raw.textAlign, ["left", "center"] as const, "O alinhamento do texto", errors, "left"),
    signature: stripControl(str(raw.signature)).trim() || DEFAULT_EMAIL_SIGNATURE,
  };
  if (layout.signature.length > EMAIL_LIMITS.signature) {
    errors.push(`A assinatura tem mais de ${EMAIL_LIMITS.signature} caracteres.`);
  }
  return { layout, errors };
}
