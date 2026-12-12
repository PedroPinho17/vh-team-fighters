import type { MigrationInterface, QueryRunner } from "typeorm";
import { ASSISTANT_ADMIN_VIEW_SQL as ADMIN_VIEW_SQL_1769600000000 } from "./1769600000000-AssistantSqlViews";

/**
 * Personal and confidential columns protected by Postgres itself, not only by the SQL
 * validator of the API.
 *
 * Before: the sensitive columns (NIF, citizen card, birth date, contacts, guardian, notes,
 * payment references, sponsor counterparts, payment instructions, account emails) lived in
 * the same `assistant_admin` views as everything else, and `vh_assistant_admin` could read
 * the whole view. A bug in the validator would have exposed them.
 *
 * Now:
 * - the base views lose every sensitive column;
 * - each group of sensitive columns lives in its own view (`atletas_identificacao`,
 *   `atletas_contactos`, …), keyed by the base view's id so the two can be joined;
 * - only the new NOLOGIN role `vh_assistant_admin_pii` may read those views (it may also read
 *   every base view, so one query can join both). `vh_assistant_admin` and
 *   `vh_assistant_editor` get permission denied on them;
 * - `AssistantSqlScopeView` rows that had a sensitive column switched on are moved to the
 *   new view (same scope, same on/off), so nothing switched on is lost or widened.
 *
 * `assistant_public` and `vh_assistant_public` are not touched.
 *
 * Idempotent (DROP … IF EXISTS before each CREATE, role created only when missing) and
 * reversible: the `down` restores the views of 1769600000000 and moves the switches back.
 */
export const ASSISTANT_PII_ROLE = "vh_assistant_admin_pii";

/** Base views whose sensitive columns move out, with their body after this migration. */
const BASE_VIEW_SQL: Record<string, string> = {
  atletas: `
    SELECT m."id" AS id, m."fullName" AS nome, m."memberNumber" AS numero_socio,
           m."isAthlete" AS e_atleta, m."isMember" AS e_socio, m."status"::text AS estado,
           EXTRACT(YEAR FROM m."birthDate")::int AS ano_nascimento, m."joinedAt" AS data_entrada,
           m."trainingPlanId" AS plano_treino_id, m."membershipPlanId" AS plano_socio_id,
           m."createdAt" AS criado_em
    FROM public."Member" m`,
  cobrancas: `
    SELECT c."id" AS id, c."memberId" AS atleta_id, c."planId" AS plano_id, c."kind"::text AS tipo,
           c."period" AS periodo, ROUND((c."amountCents")::numeric / 100, 2) AS valor_euros,
           ROUND((COALESCE(p.pago, 0))::numeric / 100, 2) AS pago_euros,
           CASE WHEN c."status" = 'WAIVED' THEN 0::numeric
                ELSE ROUND((GREATEST(c."amountCents" - COALESCE(p.pago, 0), 0))::numeric / 100, 2) END AS em_falta_euros,
           c."dueDate" AS vencimento, c."status"::text AS estado, c."amountOverridden" AS valor_ajustado,
           c."waiverReason"::text AS motivo_isencao, c."createdAt" AS criado_em
    FROM public."Charge" c
    LEFT JOIN (
      SELECT "chargeId", SUM("amountCents") AS pago FROM public."Payment" GROUP BY "chargeId"
    ) p ON p."chargeId" = c."id"`,
  pagamentos: `
    SELECT p."id" AS id, p."chargeId" AS cobranca_id, p."memberId" AS atleta_id,
           ROUND((p."amountCents")::numeric / 100, 2) AS valor_euros, p."method"::text AS metodo,
           p."paidAt" AS pago_em, p."createdAt" AS criado_em
    FROM public."Payment" p`,
  inscricoes: `
    SELECT e."id" AS id, CASE WHEN e."erasedAt" IS NULL THEN e."name" END AS nome,
           e."status"::text AS estado, e."privacyConsent" AS consentimento,
           (e."erasedAt" IS NOT NULL) AS apagada, e."createdAt" AS criado_em
    FROM public."Enrollment" e`,
  graduacoes_atletas: `
    SELECT g."memberId" AS atleta_id, g."modalityId" AS modalidade_id,
           g."currentRankId"::text AS graduacao_id, g."promotedAt" AS promovido_em,
           g."showOnPublicPage" AS mostrar_no_site
    FROM public."MemberGraduation" g`,
  exames_graduacao: `
    SELECT s."id"::text AS id, s."modalityId" AS modalidade_id, s."title" AS titulo,
           s."examDate" AS data_exame, s."examTime" AS hora, s."location" AS local,
           ROUND((s."priceCents")::numeric / 100, 2) AS preco_euros, s."status" AS estado
    FROM public."GraduationSession" s`,
  patrocinios_valores: `
    SELECT sp."id" AS patrocinador_id, sp."name" AS nome, ROUND((sp."amountCents")::numeric / 100, 2) AS valor_euros,
           sp."active" AS ativo
    FROM public."Sponsor" sp`,
  instrucoes_pagamento: `
    SELECT b."whatsappGroupName" AS grupo_whatsapp
    FROM public."BillingSettings" b`,
  utilizadores: `
    SELECT u."id" AS id, u."name" AS nome, u."role"::text AS funcao, u."active" AS ativo,
           u."createdAt" AS criado_em
    FROM public."user" u`,
};

export type AssistantPiiViewDef = {
  /** Base view the columns came from (and that the keys join to). */
  from: string;
  /** Columns that identify the row, to join with the base view (never sensitive). */
  keys: readonly string[];
  /** The personal / confidential columns. */
  sensitive: readonly string[];
  sql: string;
};

/** Views only `vh_assistant_admin_pii` may read. */
export const ASSISTANT_PII_VIEWS: Record<string, AssistantPiiViewDef> = {
  atletas_identificacao: {
    from: "atletas",
    keys: ["id"],
    sensitive: ["data_nascimento", "nif", "cartao_cidadao"],
    sql: `
    SELECT m."id" AS id, m."birthDate" AS data_nascimento, m."nif" AS nif,
           m."citizenCardNumber" AS cartao_cidadao
    FROM public."Member" m`,
  },
  atletas_contactos: {
    from: "atletas",
    keys: ["id"],
    sensitive: ["email", "telefone", "morada", "enc_educacao_nome", "enc_educacao_telefone", "enc_educacao_email"],
    sql: `
    SELECT m."id" AS id, m."email" AS email, m."phone" AS telefone, m."address" AS morada,
           m."guardianName" AS enc_educacao_nome, m."guardianPhone" AS enc_educacao_telefone,
           m."guardianEmail" AS enc_educacao_email
    FROM public."Member" m`,
  },
  atletas_notas: {
    from: "atletas",
    keys: ["id"],
    sensitive: ["notas"],
    sql: `
    SELECT m."id" AS id, m."notes" AS notas
    FROM public."Member" m`,
  },
  cobrancas_notas: {
    from: "cobrancas",
    keys: ["id"],
    sensitive: ["motivo_ajuste", "nota_isencao"],
    sql: `
    SELECT c."id" AS id, c."overrideReason" AS motivo_ajuste, c."waivedReason" AS nota_isencao
    FROM public."Charge" c`,
  },
  pagamentos_detalhes: {
    from: "pagamentos",
    keys: ["id"],
    sensitive: ["referencia", "notas"],
    sql: `
    SELECT p."id" AS id, p."reference" AS referencia, p."notes" AS notas
    FROM public."Payment" p`,
  },
  inscricoes_contactos: {
    from: "inscricoes",
    keys: ["id"],
    sensitive: ["email", "telefone", "mensagem"],
    sql: `
    SELECT e."id" AS id, CASE WHEN e."erasedAt" IS NULL THEN e."email" END AS email,
           CASE WHEN e."erasedAt" IS NULL THEN e."phone" END AS telefone,
           CASE WHEN e."erasedAt" IS NULL THEN e."message" END AS mensagem
    FROM public."Enrollment" e`,
  },
  graduacoes_atletas_notas: {
    from: "graduacoes_atletas",
    keys: ["atleta_id", "modalidade_id"],
    sensitive: ["notas"],
    sql: `
    SELECT g."memberId" AS atleta_id, g."modalityId" AS modalidade_id, g."notes" AS notas
    FROM public."MemberGraduation" g`,
  },
  exames_graduacao_notas: {
    from: "exames_graduacao",
    keys: ["id"],
    sensitive: ["notas"],
    sql: `
    SELECT s."id"::text AS id, s."notes" AS notas
    FROM public."GraduationSession" s`,
  },
  patrocinios_contrapartidas: {
    from: "patrocinios_valores",
    keys: ["patrocinador_id"],
    sensitive: ["contrapartidas"],
    sql: `
    SELECT sp."id" AS patrocinador_id, sp."counterpartNotes" AS contrapartidas
    FROM public."Sponsor" sp`,
  },
  instrucoes_pagamento_texto: {
    from: "instrucoes_pagamento",
    keys: [],
    sensitive: ["instrucoes"],
    sql: `
    SELECT b."paymentInstructions" AS instrucoes
    FROM public."BillingSettings" b`,
  },
  utilizadores_contactos: {
    from: "utilizadores",
    keys: ["id"],
    sensitive: ["email"],
    sql: `
    SELECT u."id" AS id, u."email" AS email
    FROM public."user" u`,
  },
};

/** Every `assistant_admin` view after this migration (base and personal data), name → body. */
export const ASSISTANT_ADMIN_VIEW_SQL_CURRENT: Record<string, string> = {
  ...ADMIN_VIEW_SQL_1769600000000,
  ...BASE_VIEW_SQL,
  ...Object.fromEntries(Object.entries(ASSISTANT_PII_VIEWS).map(([name, def]) => [name, def.sql])),
};

/** Sensitive columns per view after this migration: only the personal data views have any. */
export const ASSISTANT_SENSITIVE_COLUMNS_CURRENT: Record<string, readonly string[]> = Object.fromEntries(
  Object.entries(ASSISTANT_PII_VIEWS).map(([name, def]) => [name, def.sensitive]),
);

const SCHEMA = "assistant_admin";
const ADMIN_ROLE = "vh_assistant_admin";

const quoted = (names: readonly string[]) => names.map((n) => `"${SCHEMA}"."${n}"`).join(", ");

async function replaceView(queryRunner: QueryRunner, name: string, body: string): Promise<void> {
  await queryRunner.query(`DROP VIEW IF EXISTS "${SCHEMA}"."${name}"`);
  await queryRunner.query(`CREATE VIEW "${SCHEMA}"."${name}" WITH (security_barrier = true) AS ${body.trim()}`);
}

type ScopeRow = { scope: string; viewName: string; enabled: boolean; columns: string[] };

async function scopeRows(queryRunner: QueryRunner): Promise<ScopeRow[]> {
  return (await queryRunner.query(
    `SELECT "scope", "viewName", "enabled", "columns" FROM "AssistantSqlScopeView"`,
  )) as ScopeRow[];
}

async function upsertRow(queryRunner: QueryRunner, row: ScopeRow): Promise<void> {
  await queryRunner.query(
    `INSERT INTO "AssistantSqlScopeView" ("scope", "viewName", "enabled", "columns")
     VALUES ($1, $2, $3, $4::text[])
     ON CONFLICT ("scope", "viewName") DO UPDATE SET "enabled" = EXCLUDED."enabled", "columns" = EXCLUDED."columns",
       "updatedAt" = CURRENT_TIMESTAMP`,
    [row.scope, row.viewName, row.enabled, row.columns],
  );
}

export class AssistantSqlPersonalDataViews1769800000000 implements MigrationInterface {
  name = "AssistantSqlPersonalDataViews1769800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Cluster-wide role, created only when missing (same pattern as 1769600000000).
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${ASSISTANT_PII_ROLE}') THEN
          BEGIN
            EXECUTE format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', '${ASSISTANT_PII_ROLE}');
          EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL;
          END;
        END IF;
        -- A superuser may SET ROLE to anyone; any other owner needs the membership.
        IF NOT (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) THEN
          EXECUTE format('GRANT %I TO %I', '${ASSISTANT_PII_ROLE}', current_user);
        END IF;
      END $$`);

    for (const [name, body] of Object.entries(BASE_VIEW_SQL)) await replaceView(queryRunner, name, body);
    for (const [name, def] of Object.entries(ASSISTANT_PII_VIEWS)) await replaceView(queryRunner, name, def.sql);

    const baseNames = Object.keys(BASE_VIEW_SQL);
    const piiNames = Object.keys(ASSISTANT_PII_VIEWS);
    // Recreated base views lost their grants: the admin role reads them again, never the new ones.
    await queryRunner.query(`GRANT SELECT ON ${quoted(baseNames)} TO "${ADMIN_ROLE}"`);
    await queryRunner.query(`REVOKE ALL ON ${quoted(piiNames)} FROM PUBLIC, "${ADMIN_ROLE}", "vh_assistant_editor", "vh_assistant_public"`);
    // The personal data role: every admin view (to join) and the personal data views. Nothing else.
    await queryRunner.query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM "${ASSISTANT_PII_ROLE}"`);
    await queryRunner.query(`GRANT USAGE ON SCHEMA "${SCHEMA}" TO "${ASSISTANT_PII_ROLE}"`);
    await queryRunner.query(
      `GRANT SELECT ON ${quoted(Object.keys(ASSISTANT_ADMIN_VIEW_SQL_CURRENT))} TO "${ASSISTANT_PII_ROLE}"`,
    );

    // Move what was switched on: sensitive columns go to their new view, same scope and on/off.
    const rows = await scopeRows(queryRunner);
    for (const row of rows) {
      const moved = Object.entries(ASSISTANT_PII_VIEWS).filter(([, def]) => def.from === row.viewName);
      if (!moved.length) continue;
      const allSensitive = new Set(moved.flatMap(([, def]) => def.sensitive));
      for (const [piiName, def] of moved) {
        const on = def.sensitive.filter((c) => row.columns.includes(c));
        if (!on.length) continue;
        await upsertRow(queryRunner, {
          scope: row.scope,
          viewName: piiName,
          enabled: row.enabled,
          columns: [...def.keys, ...on],
        });
      }
      const kept = row.columns.filter((c) => !allSensitive.has(c));
      if (kept.length !== row.columns.length) {
        await upsertRow(queryRunner, { ...row, columns: kept });
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Switches back onto the base views, then the personal data rows go away.
    const piiNames = Object.keys(ASSISTANT_PII_VIEWS);
    const rows = await scopeRows(queryRunner);
    const byKey = new Map(rows.map((r) => [`${r.scope}:${r.viewName}`, r]));
    for (const row of rows) {
      const def = ASSISTANT_PII_VIEWS[row.viewName];
      if (!def) continue;
      const on = def.sensitive.filter((c) => row.columns.includes(c));
      if (on.length) {
        const key = `${row.scope}:${def.from}`;
        const base = byKey.get(key) ?? { scope: row.scope, viewName: def.from, enabled: row.enabled, columns: [] };
        const merged: ScopeRow = { ...base, columns: [...new Set([...base.columns, ...on])] };
        byKey.set(key, merged);
        await upsertRow(queryRunner, merged);
      }
    }
    await queryRunner.query(
      `DELETE FROM "AssistantSqlScopeView" WHERE "viewName" = ANY ($1::text[])`,
      [piiNames],
    );

    for (const name of piiNames) await queryRunner.query(`DROP VIEW IF EXISTS "${SCHEMA}"."${name}"`);
    for (const name of Object.keys(BASE_VIEW_SQL)) {
      await replaceView(queryRunner, name, ADMIN_VIEW_SQL_1769600000000[name]!);
    }
    await queryRunner.query(`GRANT SELECT ON ${quoted(Object.keys(BASE_VIEW_SQL))} TO "${ADMIN_ROLE}"`);

    // This database's grants always go; the role itself may still be used by another database of
    // the cluster, so it is kept in that case (the revokes stay outside the block that may fail).
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${ASSISTANT_PII_ROLE}') THEN
          EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA "${SCHEMA}" FROM %I', '${ASSISTANT_PII_ROLE}');
          EXECUTE format('REVOKE ALL ON SCHEMA "${SCHEMA}" FROM %I', '${ASSISTANT_PII_ROLE}');
          BEGIN
            EXECUTE format('DROP ROLE %I', '${ASSISTANT_PII_ROLE}');
          EXCEPTION
            WHEN dependent_objects_still_exist THEN
              RAISE NOTICE 'Role % still used by another database; kept.', '${ASSISTANT_PII_ROLE}';
            -- The app role (no CREATEROLE) cannot drop roles: an operator removes it if wanted.
            WHEN insufficient_privilege THEN
              RAISE NOTICE 'Role % kept: no privilege to drop it.', '${ASSISTANT_PII_ROLE}';
          END;
        END IF;
      END $$`);
  }
}
