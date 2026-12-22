import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { SMTP_SETTINGS_ID, SmtpSettings, UserRole } from "@vh/database";
import { escapeHtml, getBrandConfig, isSuperAdmin } from "@vh/shared";
import { AuditService } from "../billing/audit.service";
import {
  decryptSecret,
  encryptSecret,
  readSettingsEncryptionKey,
  requireSettingsEncryptionKey,
} from "../common/settings-crypto";
import {
  createMailTransportFromConfig,
  envSmtpConfig,
  formatMailFrom,
  getEffectiveSmtpConfig,
  invalidateMailConfigCache,
  isDevLikeSmtp,
  mailRecipient,
  registerMailConfigLoader,
  SMTP_DEV_LIKE_PRODUCTION,
  smtpSecureFlag,
  type EffectiveSmtpConfig,
} from "../reminders/mail";
import type { SmtpTestEmailDto, UpdateSmtpSettingsDto } from "./smtp.dto";

export const SMTP_SUPER_ADMIN_ONLY =
  "Só um Super Administrador pode gerir o email de envio.";

export const SMTP_PASSWORD_UNREADABLE =
  "A palavra-passe guardada não pode ser lida. Volte a escrevê-la.";

export const SMTP_TEST_GENERIC_ERROR =
  "Não foi possível enviar o email de teste. Verifica as definições e tenta outra vez.";

export const SMTP_TEST_NO_RECIPIENT =
  "A tua conta não tem um endereço de email para receber o teste.";

export type SmtpAdminView = {
  id: string;
  enabled: boolean;
  host: string | null;
  port: number | null;
  secure: boolean;
  username: string | null;
  fromName: string | null;
  fromAddress: string | null;
  passwordSet: boolean;
  passwordUnreadable: boolean;
  updatedAt: string | null;
  /** Production + effective SMTP looks like Mailpit/localhost. */
  unsafeProductionSmtp: boolean;
  effectiveSource: "db" | "env";
};

@Injectable()
export class SmtpService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SmtpService.name);

  constructor(
    @InjectRepository(SmtpSettings)
    private readonly settings: Repository<SmtpSettings>,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  onModuleInit() {
    registerMailConfigLoader(() => this.loadEffectiveConfig());
    void this.warnIfUnsafeProduction();
  }

  onModuleDestroy() {
    registerMailConfigLoader(null);
  }

  assertSuperAdmin(role: unknown) {
    if (!isSuperAdmin(role)) {
      throw new ForbiddenException(SMTP_SUPER_ADMIN_ONLY);
    }
  }

  private async warnIfUnsafeProduction() {
    if (process.env.NODE_ENV !== "production") return;
    try {
      const config = await getEffectiveSmtpConfig();
      if (config.isDevLike) {
        this.logger.warn(
          "SMTP efectivo em produção aponta para localhost/Mailpit — envios bloqueados até configurar um servidor real.",
        );
      }
    } catch (error) {
      this.logger.warn(
        `Não foi possível verificar o SMTP na arranque: ${error instanceof Error ? error.name : "erro"}`,
      );
    }
  }

  private async findRow(): Promise<SmtpSettings | null> {
    return this.settings.findOne({ where: { id: SMTP_SETTINGS_ID } });
  }

  /**
   * Decrypt DB password or return { unreadable: true }.
   * Never throws to callers — logs a generic warning without secrets.
   */
  private tryDecryptPassword(row: SmtpSettings): {
    password?: string;
    unreadable: boolean;
  } {
    if (!row.passwordCiphertext || !row.passwordIv || !row.passwordAuthTag) {
      return { unreadable: false };
    }
    let key: Buffer | null;
    try {
      key = readSettingsEncryptionKey();
    } catch {
      this.logger.warn("SETTINGS_ENCRYPTION_KEY inválida — palavra-passe SMTP ilegível.");
      return { unreadable: true };
    }
    if (!key) {
      this.logger.warn("SETTINGS_ENCRYPTION_KEY em falta — palavra-passe SMTP ilegível.");
      return { unreadable: true };
    }
    try {
      const password = decryptSecret(
        {
          ciphertext: row.passwordCiphertext,
          iv: row.passwordIv,
          authTag: row.passwordAuthTag,
        },
        key,
      );
      return { password, unreadable: false };
    } catch {
      this.logger.warn("Falha ao desencriptar a palavra-passe SMTP — a usar o fallback do ambiente.");
      return { unreadable: true };
    }
  }

  private dbConfigFromRow(
    row: SmtpSettings,
    password: string | undefined,
  ): EffectiveSmtpConfig | null {
    if (!row.enabled) return null;
    const host = row.host?.trim() ?? "";
    const fromAddress = row.fromAddress?.trim() ?? "";
    if (!host || !fromAddress) return null;
    const port = row.port != null && Number.isFinite(row.port) ? Number(row.port) : 587;
    const user = row.username?.trim() || undefined;
    return {
      host,
      port,
      secure: row.secure ?? smtpSecureFlag(port),
      user,
      pass: password,
      fromName: row.fromName?.trim() ?? "",
      fromAddress,
      isDevLike: isDevLikeSmtp(host, port),
      source: "db",
    };
  }

  async loadEffectiveConfig(): Promise<EffectiveSmtpConfig> {
    const row = await this.findRow();
    if (!row) return envSmtpConfig();
    const { password, unreadable } = this.tryDecryptPassword(row);
    if (unreadable) return envSmtpConfig();
    const fromDb = this.dbConfigFromRow(row, password);
    return fromDb ?? envSmtpConfig();
  }

  async getAdminView(actorRole: unknown): Promise<SmtpAdminView> {
    this.assertSuperAdmin(actorRole);
    const row = await this.findRow();
    const effective = await getEffectiveSmtpConfig();
    const passwordParts = row
      ? this.tryDecryptPassword(row)
      : { unreadable: false as const, password: undefined };
    const passwordSet = Boolean(
      row?.passwordCiphertext && row.passwordIv && row.passwordAuthTag,
    );
    return {
      id: SMTP_SETTINGS_ID,
      enabled: row?.enabled ?? false,
      host: row?.host ?? null,
      port: row?.port ?? null,
      secure: row?.secure ?? false,
      username: row?.username ?? null,
      fromName: row?.fromName ?? null,
      fromAddress: row?.fromAddress ?? null,
      passwordSet,
      passwordUnreadable: passwordParts.unreadable,
      updatedAt: row?.updatedAt?.toISOString() ?? null,
      unsafeProductionSmtp: process.env.NODE_ENV === "production" && effective.isDevLike,
      effectiveSource: effective.source,
    };
  }

  async update(
    dto: UpdateSmtpSettingsDto,
    actor: { id: string; role: string | null | undefined },
  ): Promise<SmtpAdminView> {
    this.assertSuperAdmin(actor.role);
    let row = await this.findRow();
    if (!row) {
      row = this.settings.create({ id: SMTP_SETTINGS_ID });
    }

    const changedFields: string[] = [];
    const hadPassword = Boolean(row.passwordCiphertext);

    if (row.enabled !== dto.enabled) changedFields.push("enabled");
    row.enabled = dto.enabled;

    if (dto.host !== undefined) {
      const next = dto.host?.trim() || null;
      if (next !== row.host) changedFields.push("host");
      row.host = next;
    }
    if (dto.port !== undefined) {
      if (dto.port !== row.port) changedFields.push("port");
      row.port = dto.port;
    }
    if (row.secure !== dto.secure) changedFields.push("secure");
    row.secure = dto.secure;

    if (dto.username !== undefined) {
      const next = dto.username?.trim() || null;
      if (next !== row.username) changedFields.push("username");
      row.username = next;
    }
    if (dto.fromName !== undefined) {
      const next = (dto.fromName ?? "").replace(/[\r\n]+/g, " ").trim() || null;
      if (next !== row.fromName) changedFields.push("fromName");
      row.fromName = next;
    }
    if (dto.fromAddress !== undefined) {
      const next = dto.fromAddress?.trim() || null;
      if (next !== row.fromAddress) changedFields.push("fromAddress");
      row.fromAddress = next;
    }

    let passwordAction: "set" | "cleared" | "unchanged" = "unchanged";
    if (dto.clearPassword) {
      if (hadPassword) {
        passwordAction = "cleared";
        changedFields.push("password");
      }
      row.passwordCiphertext = null;
      row.passwordIv = null;
      row.passwordAuthTag = null;
    } else if (dto.password != null && dto.password !== "") {
      let key: Buffer;
      try {
        key = requireSettingsEncryptionKey();
      } catch (error) {
        throw new BadRequestException(
          error instanceof Error ? error.message : "Chave de encriptação em falta.",
        );
      }
      const enc = encryptSecret(dto.password, key);
      row.passwordCiphertext = enc.ciphertext;
      row.passwordIv = enc.iv;
      row.passwordAuthTag = enc.authTag;
      passwordAction = "set";
      changedFields.push("password");
    }

    row.updatedByUserId = actor.id;
    await this.settings.save(row);
    invalidateMailConfigCache();

    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role ?? UserRole.SUPER_ADMIN,
      action: "SMTP_SETTINGS_UPDATED",
      entityType: "SmtpSettings",
      entityId: SMTP_SETTINGS_ID,
      metadata: {
        fields: [...new Set(changedFields)],
        password: passwordAction,
      },
    });

    return this.getAdminView(actor.role);
  }

  /**
   * Build a one-off config from optional form draft + stored secrets.
   * Does not persist.
   */
  private async resolveTestConfig(draft?: SmtpTestEmailDto): Promise<EffectiveSmtpConfig> {
    if (!draft || draft.enabled === false) {
      // Draft disabled → fall through to effective (may still be env).
      if (draft && draft.enabled === false) {
        return envSmtpConfig();
      }
    }

    const row = await this.findRow();
    const useDraft = Boolean(draft && (draft.host != null || draft.enabled === true));

    if (!useDraft) {
      return this.loadEffectiveConfig();
    }

    const host = (draft!.host ?? row?.host ?? "").trim();
    const fromAddress = (draft!.fromAddress ?? row?.fromAddress ?? "").trim();
    const port =
      draft!.port != null && Number.isFinite(draft!.port)
        ? Number(draft!.port)
        : row?.port != null
          ? Number(row.port)
          : 587;
    const secure =
      draft!.secure != null ? draft!.secure : (row?.secure ?? smtpSecureFlag(port));
    const fromName = (draft!.fromName ?? row?.fromName ?? "").replace(/[\r\n]+/g, " ").trim();
    const username = (draft!.username ?? row?.username ?? "").trim() || undefined;

    let password: string | undefined;
    if (draft!.password != null && draft!.password !== "") {
      password = draft!.password;
    } else if (row) {
      const dec = this.tryDecryptPassword(row);
      if (dec.unreadable) {
        throw new BadRequestException(SMTP_PASSWORD_UNREADABLE);
      }
      password = dec.password;
    }

    if (!host || !fromAddress) {
      return this.loadEffectiveConfig();
    }

    return {
      host,
      port,
      secure,
      user: username,
      pass: password,
      fromName,
      fromAddress,
      isDevLike: isDevLikeSmtp(host, port),
      source: "db",
    };
  }

  async sendTestEmail(
    actor: {
      id: string;
      role: string | null | undefined;
      email?: string | null;
      name?: string | null;
    },
    draft?: SmtpTestEmailDto,
  ): Promise<{ ok: true; message: string }> {
    this.assertSuperAdmin(actor.role);
    const to = actor.email?.trim();
    if (!to) {
      throw new BadRequestException(SMTP_TEST_NO_RECIPIENT);
    }

    let config: EffectiveSmtpConfig;
    try {
      config = await this.resolveTestConfig(draft);
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException(SMTP_TEST_GENERIC_ERROR);
    }

    try {
      const transport = await createMailTransportFromConfig(config);
      const clubName = getBrandConfig().clubName;
      await transport.sendMail({
        from: formatMailFrom(config.fromName, config.fromAddress),
        to: mailRecipient(to, actor.name),
        subject: `Email de teste — ${clubName}`,
        text: `Este é um email de teste das definições de envio do backoffice da ${clubName}.`,
        html: `<p>Este é um email de teste das definições de envio do backoffice da ${escapeHtml(clubName)}.</p>`,
      });
      return { ok: true, message: "Email de teste enviado. Verifica a tua caixa de entrada." };
    } catch (error) {
      this.logger.warn(
        `Email de teste falhou (${error instanceof Error ? error.name : "erro"})`,
      );
      if (error instanceof Error && error.message === SMTP_DEV_LIKE_PRODUCTION) {
        throw new BadRequestException(SMTP_DEV_LIKE_PRODUCTION);
      }
      throw new BadRequestException(SMTP_TEST_GENERIC_ERROR);
    }
  }
}
