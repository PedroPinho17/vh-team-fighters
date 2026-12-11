import { InjectQueue } from "@nestjs/bullmq";
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import type { Queue } from "bullmq";
import type { Repository } from "typeorm";
import {
  EMAIL_LAYOUT_ID,
  EmailLayout,
  EmailTemplate,
  EmailTemplateKey as DbEmailTemplateKey,
  SiteHome,
  SiteSettings,
} from "@vh/database";
import {
  DEFAULT_CLUB_NAME,
  DEFAULT_EMAIL_LAYOUT,
  EMAIL_TEMPLATE_DEFINITIONS,
  defaultEmailContent,
  emailSampleVariables,
  emailTemplateDefinition,
  isEmailTemplateKey,
  normalizeWhatsAppDigits,
  validateEmailLayout,
  validateEmailTemplate,
  type EmailLayoutInput,
  type EmailTemplateContent,
  type EmailTemplateKey,
} from "@vh/shared";
import { RedisRateLimiter } from "../common/rate-limit";
import { isMediaKey } from "../media/media-folders";
import { MediaService } from "../media/media.service";
import { RedisService } from "../redis/redis.service";
import { EMAIL_REMINDERS_QUEUE, EMAIL_TEST_JOB, type EmailTestJobData } from "../reminders/reminders.constants";
import type { RenderedEmail, ResolvedEmailLayout } from "./email-renderer";
import { emailMediaUrl } from "./email-urls";
import { renderTemplateWith, setEmailRenderer } from "./email-registry";

/** «Enviar teste para mim»: a handful per admin every 10 minutes. */
export const TEST_SEND_RATE_LIMIT = { limit: 5, windowMs: 10 * 60 * 1000 } as const;
export const TEST_SUBJECT_PREFIX = "[TESTE] ";

export type EmailActor = { id: string; email: string; name?: string | null };

/** Layout row or the defaults in code (site logo, club colour, contacts from the site). */
export type EmailLayoutView = EmailLayoutInput & {
  customised: boolean;
  /** Logo used when logoKey is empty (the site logo). */
  siteLogoKey: string | null;
  updatedAt: string | null;
};

function blocksForDb(content: EmailTemplateContent): Array<Record<string, unknown>> {
  return content.blocks.map((b) => ({ ...b }) as Record<string, unknown>);
}

/** Site setting ("@clube", "instagram.com/clube" or a URL) → https URL, or null. */
export function instagramUrlFrom(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  const handle = raw
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "")
    .replace(/^@/, "")
    .replace(/\/+$/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(handle) ? `https://instagram.com/${handle}` : null;
}

function badRequest(errors: string[]): BadRequestException {
  return new BadRequestException({ message: errors.join(" "), errors });
}

@Injectable()
export class EmailsService implements OnModuleInit {
  private readonly logger = new Logger(EmailsService.name);
  private limiter!: RedisRateLimiter;

  constructor(
    @InjectRepository(EmailTemplate) private readonly templates: Repository<EmailTemplate>,
    @InjectRepository(EmailLayout) private readonly layouts: Repository<EmailLayout>,
    @InjectRepository(SiteSettings) private readonly siteSettings: Repository<SiteSettings>,
    @InjectRepository(SiteHome) private readonly siteHome: Repository<SiteHome>,
    @InjectQueue(EMAIL_REMINDERS_QUEUE) private readonly queue: Queue,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(MediaService) private readonly media: MediaService,
  ) {}

  onModuleInit(): void {
    this.limiter = new RedisRateLimiter(
      this.redis.client,
      TEST_SEND_RATE_LIMIT.limit,
      TEST_SEND_RATE_LIMIT.windowMs,
      "rl:email-test",
    );
    // Better Auth builds its reset email outside Nest: give it the editable template.
    setEmailRenderer((key, vars) => this.render(key, vars));
  }

  // ------------------------------------------------------------------ sending

  /**
   * The email ready to send, with the club layout and the edited (or original) content.
   * Null when an optional email was switched off in «Emails».
   */
  async render(key: EmailTemplateKey, vars: Record<string, string>): Promise<RenderedEmail | null> {
    const def = emailTemplateDefinition(key);
    if (!def) throw new Error(`Modelo de email desconhecido: ${key}`);
    const row = await this.templates.findOneBy({ key: key as DbEmailTemplateKey });
    if (row && def.optional && !row.enabled) return null;
    const content = row ? this.contentOf(row) : defaultEmailContent(key);
    const layout = await this.resolveLayout(await this.layoutView());
    return renderTemplateWith(key, content, layout, vars);
  }

  private contentOf(row: EmailTemplate): EmailTemplateContent {
    // Stored rows were validated on save; normalising again keeps old rows safe too.
    return validateEmailTemplate(row.key as EmailTemplateKey, {
      subject: row.subject,
      preheader: row.preheader,
      blocks: row.blocks,
      signature: row.signature,
    }).content;
  }

  // ------------------------------------------------------------------ layout

  private async clubName(): Promise<string> {
    const [row] = await this.siteSettings.find({ order: { createdAt: "ASC" }, take: 1 });
    return row?.clubName?.trim() || DEFAULT_CLUB_NAME;
  }

  async layoutView(): Promise<EmailLayoutView> {
    const [row, [settings], [home]] = await Promise.all([
      this.layouts.findOneBy({ id: EMAIL_LAYOUT_ID }),
      this.siteSettings.find({ order: { createdAt: "ASC" }, take: 1 }),
      this.siteHome.find({ order: { createdAt: "ASC" }, take: 1 }),
    ]);
    const siteLogoKey = home?.logoKey ?? null;
    if (row) {
      return {
        logoKey: row.logoKey,
        headerImageKey: row.headerImageKey,
        primaryColor: row.primaryColor,
        footerText: row.footerText,
        instagramUrl: row.instagramUrl,
        facebookUrl: row.facebookUrl,
        websiteUrl: row.websiteUrl,
        whatsappNumber: row.whatsappNumber,
        legalNote: row.legalNote,
        theme: row.theme as EmailLayoutInput["theme"],
        logoPosition: row.logoPosition as EmailLayoutInput["logoPosition"],
        logoSize: row.logoSize as EmailLayoutInput["logoSize"],
        footerImageKey: row.footerImageKey,
        footerImagePosition: row.footerImagePosition as EmailLayoutInput["footerImagePosition"],
        footerImageLinkUrl: row.footerImageLinkUrl,
        textAlign: row.textAlign as EmailLayoutInput["textAlign"],
        signature: row.signature,
        customised: true,
        siteLogoKey,
        updatedAt: row.updatedAt.toISOString(),
      };
    }
    return {
      ...DEFAULT_EMAIL_LAYOUT,
      footerText: settings?.associationAddress?.trim() || null,
      instagramUrl: instagramUrlFrom(settings?.associationInstagram),
      whatsappNumber: normalizeWhatsAppDigits(settings?.associationWhatsapp) ?? null,
      customised: false,
      siteLogoKey,
      updatedAt: null,
    };
  }

  private async resolveLayout(view: EmailLayoutInput & { siteLogoKey: string | null }): Promise<ResolvedEmailLayout> {
    const social: ResolvedEmailLayout["social"] = [];
    if (view.instagramUrl) social.push({ label: "Instagram", url: view.instagramUrl });
    if (view.facebookUrl) social.push({ label: "Facebook", url: view.facebookUrl });
    if (view.websiteUrl) social.push({ label: "Site", url: view.websiteUrl });
    const wa = normalizeWhatsAppDigits(view.whatsappNumber);
    if (wa) social.push({ label: "WhatsApp", url: `https://wa.me/${wa}` });
    return {
      clubName: await this.clubName(),
      logoUrl: emailMediaUrl(view.logoKey ?? view.siteLogoKey),
      headerImageUrl: emailMediaUrl(view.headerImageKey),
      primaryColor: view.primaryColor,
      footerText: view.footerText,
      social,
      legalNote: view.legalNote,
      theme: view.theme,
      logoPosition: view.logoPosition,
      logoSize: view.logoSize,
      footerImageUrl: emailMediaUrl(view.footerImageKey),
      footerImagePosition: view.footerImagePosition,
      footerImageLinkUrl: view.footerImageLinkUrl,
      textAlign: view.textAlign,
      signature: view.signature,
    };
  }

  private async ensureLayoutImageKeys(layout: EmailLayoutInput): Promise<EmailLayoutInput> {
    const safeKey = async (key: string | null, label: string) => {
      if (!key) return null;
      if (!isMediaKey(key)) throw badRequest([`${label}: carrega a imagem outra vez.`]);
      return this.media.ensureEmailSafeImage(key);
    };
    return {
      ...layout,
      logoKey: await safeKey(layout.logoKey, "Logótipo"),
      headerImageKey: await safeKey(layout.headerImageKey, "Imagem de cabeçalho"),
      footerImageKey: await safeKey(layout.footerImageKey, "Imagem do rodapé"),
    };
  }

  private async ensureContentImageKeys(content: EmailTemplateContent): Promise<EmailTemplateContent> {
    const blocks = await Promise.all(
      content.blocks.map(async (block) => {
        if (block.type !== "image" || !block.key) return block;
        return { ...block, key: await this.media.ensureEmailSafeImage(block.key) };
      }),
    );
    return { ...content, blocks };
  }

  private parseLayout(input: unknown): EmailLayoutInput {
    const { layout, errors } = validateEmailLayout(input);
    for (const [k, name] of [
      [layout.logoKey, "Logótipo"],
      [layout.headerImageKey, "Imagem de cabeçalho"],
      [layout.footerImageKey, "Imagem do rodapé"],
    ] as const) {
      if (k && !isMediaKey(k)) errors.push(`${name}: carrega a imagem outra vez.`);
    }
    if (errors.length) throw badRequest(errors);
    return layout;
  }

  async saveLayout(input: unknown, actor: EmailActor): Promise<EmailLayoutView> {
    const layout = await this.ensureLayoutImageKeys(this.parseLayout(input));
    await this.layouts.save(
      this.layouts.create({ id: EMAIL_LAYOUT_ID, ...layout, updatedByUserId: actor.id }),
    );
    return this.layoutView();
  }

  async resetLayout(): Promise<EmailLayoutView> {
    await this.layouts.delete({ id: EMAIL_LAYOUT_ID });
    return this.layoutView();
  }

  // ------------------------------------------------------------------ templates

  private assertKey(key: string): EmailTemplateKey {
    if (!isEmailTemplateKey(key)) throw new NotFoundException("Este email não existe.");
    return key;
  }

  async list() {
    const rows = await this.templates.find({ relations: { updatedBy: true } });
    const byKey = new Map(rows.map((r) => [r.key as string, r]));
    return EMAIL_TEMPLATE_DEFINITIONS.map((def) => {
      const row = byKey.get(def.key);
      return {
        key: def.key,
        group: def.group,
        label: def.label,
        description: def.description,
        optional: def.optional,
        customised: Boolean(row),
        enabled: row ? row.enabled || !def.optional : true,
        updatedAt: row?.updatedAt.toISOString() ?? null,
        updatedBy: row?.updatedBy?.name ?? null,
      };
    });
  }

  async get(rawKey: string) {
    const key = this.assertKey(rawKey);
    const def = emailTemplateDefinition(key)!;
    const row = await this.templates.findOne({ where: { key: key as DbEmailTemplateKey }, relations: { updatedBy: true } });
    return {
      key,
      group: def.group,
      label: def.label,
      description: def.description,
      optional: def.optional,
      variables: def.variables.map((v) => ({ key: v.key, label: v.label, link: Boolean(v.link) })),
      required: [...def.required],
      customised: Boolean(row),
      enabled: row ? row.enabled || !def.optional : true,
      updatedAt: row?.updatedAt.toISOString() ?? null,
      updatedBy: row?.updatedBy?.name ?? null,
      content: row ? this.contentOf(row) : defaultEmailContent(key),
      defaults: defaultEmailContent(key),
    };
  }

  private parseContent(key: EmailTemplateKey, input: unknown): EmailTemplateContent {
    const { content, errors } = validateEmailTemplate(key, input);
    content.blocks.forEach((b, i) => {
      if (b.type === "image" && b.key && !isMediaKey(b.key) && !errors.some((e) => e.includes(`bloco ${i + 1} (Imagem)`))) {
        errors.push(`O bloco ${i + 1} (Imagem) não tem uma imagem carregada.`);
      }
    });
    if (errors.length) throw badRequest(errors);
    return content;
  }

  async save(rawKey: string, input: unknown, actor: EmailActor) {
    const key = this.assertKey(rawKey);
    const def = emailTemplateDefinition(key)!;
    const body = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
    if (body.enabled === false && !def.optional) {
      throw badRequest(["Este email é necessário e não pode ser desativado."]);
    }
    const content = await this.ensureContentImageKeys(this.parseContent(key, body));
    await this.templates.save(
      this.templates.create({
        key: key as DbEmailTemplateKey,
        subject: content.subject,
        preheader: content.preheader,
        blocks: blocksForDb(content),
        signature: content.signature,
        enabled: def.optional ? body.enabled !== false : true,
        updatedByUserId: actor.id,
      }),
    );
    return this.get(key);
  }

  /** «Repor original»: the override goes away, the defaults in code are used again. */
  async reset(rawKey: string) {
    const key = this.assertKey(rawKey);
    await this.templates.delete({ key: key as DbEmailTemplateKey });
    return this.get(key);
  }

  // ------------------------------------------------------------------ preview / test

  /**
   * Sample render of a template (saved, or the draft on screen) with the layout (saved or
   * draft). Invalid drafts still render — the errors come back next to the preview.
   */
  async preview(rawKey: string, body: unknown) {
    const key = this.assertKey(rawKey);
    const raw = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
    let content: EmailTemplateContent;
    let errors: string[] = [];
    if (raw.content !== undefined) {
      const v = validateEmailTemplate(key, raw.content);
      content = v.content;
      errors = v.errors;
      content.blocks = content.blocks.filter((b) => b.type !== "image" || isMediaKey(b.key));
    } else {
      const row = await this.templates.findOneBy({ key: key as DbEmailTemplateKey });
      content = row ? this.contentOf(row) : defaultEmailContent(key);
    }
    const layout = await this.previewLayout(raw.layout);
    const out = renderTemplateWith(key, content, layout.resolved, emailSampleVariables(key));
    return { ...out, errors: [...errors, ...layout.errors] };
  }

  private async previewLayout(draft: unknown): Promise<{ resolved: ResolvedEmailLayout; errors: string[] }> {
    const saved = await this.layoutView();
    if (draft === undefined) return { resolved: await this.resolveLayout(saved), errors: [] };
    const { layout, errors } = validateEmailLayout(draft);
    const safe: EmailLayoutInput = {
      ...layout,
      primaryColor: /^#[0-9a-f]{6}$/.test(layout.primaryColor) ? layout.primaryColor : saved.primaryColor,
      logoKey: layout.logoKey && isMediaKey(layout.logoKey) ? layout.logoKey : null,
      headerImageKey: layout.headerImageKey && isMediaKey(layout.headerImageKey) ? layout.headerImageKey : null,
      footerImageKey: layout.footerImageKey && isMediaKey(layout.footerImageKey) ? layout.footerImageKey : null,
      instagramUrl: errors.some((e) => e.startsWith("O Instagram")) ? null : layout.instagramUrl,
      facebookUrl: errors.some((e) => e.startsWith("O Facebook")) ? null : layout.facebookUrl,
      websiteUrl: errors.some((e) => e.startsWith("O site")) ? null : layout.websiteUrl,
      footerImageLinkUrl: errors.some((e) => e.startsWith("A ligação da imagem do rodapé"))
        ? null
        : layout.footerImageLinkUrl,
      signature: layout.signature || saved.signature,
    };
    return { resolved: await this.resolveLayout({ ...safe, siteLogoKey: saved.siteLogoKey }), errors };
  }

  /**
   * «Enviar teste para mim»: sample data, «[TESTE]» in the subject, always to the signed-in
   * admin's own address (never to an address from the request). Goes through the mail queue.
   */
  async sendTest(rawKey: string, body: unknown, actor: EmailActor) {
    const key = this.assertKey(rawKey);
    if (!actor.email) throw badRequest(["A tua conta não tem email para receber o teste."]);
    if (!(await this.limiter.allow(actor.id))) {
      throw new HttpException(
        "Enviaste muitos emails de teste. Espera alguns minutos e tenta outra vez.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const out = await this.preview(key, body);
    const data: EmailTestJobData = {
      to: actor.email,
      name: actor.name ?? null,
      subject: `${TEST_SUBJECT_PREFIX}${out.subject}`,
      html: out.html,
      text: out.text,
    };
    await this.queue.add(EMAIL_TEST_JOB, data, { attempts: 2, removeOnComplete: 100, removeOnFail: 100 });
    this.logger.log(`Test email «${key}» queued for user ${actor.id}`);
    return { sentTo: actor.email };
  }
}
