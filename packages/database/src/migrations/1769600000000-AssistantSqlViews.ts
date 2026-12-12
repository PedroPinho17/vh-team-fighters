import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Read-only SQL for the assistants (text-to-SQL).
 *
 * The model never sees the real tables. It may only query views in two dedicated schemas:
 * - `assistant_admin`: what the backoffice already shows. Personal / confidential columns
 *   (NIF, contacts, addresses, citizen card, notes, IBAN) are included but listed in
 *   `ASSISTANT_SENSITIVE_COLUMNS` and start OFF; credentials (password hashes, tokens,
 *   secrets, encrypted settings) are never in any view.
 * - `assistant_public`: only what the public site shows (published rows only).
 *
 * Every view is `security_barrier`, so filters typed by the model can never run before the
 * view's own filters (no leaking of unpublished rows through errors or side effects).
 *
 * Three NOLOGIN roles get USAGE on one schema and SELECT on its views only; nothing on the
 * `public` schema tables. The API runs each assistant query inside
 * `BEGIN READ ONLY` + `SET LOCAL ROLE <role>` on its normal connection, so no extra password
 * or connection string is needed:
 * - `vh_assistant_admin`: every `assistant_admin` view (SUPER_ADMIN, ADMIN, PRESIDENT);
 * - `vh_assistant_editor`: only the site content views of `assistant_admin` (no money,
 *   no athletes, no enrollments);
 * - `vh_assistant_public`: every `assistant_public` view.
 *
 * `AssistantSqlScopeView` keeps, per scope (public and each backoffice role), which views and
 * columns are on, always inside this ceiling.
 *
 * Roles are cluster-wide, so creation is idempotent and the `down` only drops them when no
 * other database still uses them.
 */
export const ASSISTANT_ROLES = ["vh_assistant_admin", "vh_assistant_editor", "vh_assistant_public"] as const;

/** `assistant_admin` views the content-only role (EDITOR) may read. */
export const ASSISTANT_EDITOR_VIEWS = [
  "modalidades",
  "horarios",
  "horario_modalidades",
  "excecoes_horario",
  "pessoas",
  "pessoa_modalidades",
  "percursos",
  "eventos",
  "noticias",
  "galeria_albuns",
  "galeria_fotos",
  "faq",
  "patrocinadores",
  "historia",
  "associacao",
] as const;

/**
 * Columns of `assistant_admin` views that carry personal or confidential data. They are part
 * of the ceiling (a SUPER_ADMIN may turn them on, after a warning) but start OFF everywhere.
 * Credentials (password hashes, tokens, secrets, encrypted settings) are never in any view.
 */
export const ASSISTANT_SENSITIVE_COLUMNS: Record<string, readonly string[]> = {
  atletas: [
    "data_nascimento",
    "nif",
    "cartao_cidadao",
    "email",
    "telefone",
    "morada",
    "enc_educacao_nome",
    "enc_educacao_telefone",
    "enc_educacao_email",
    "notas",
  ],
  cobrancas: ["motivo_ajuste", "nota_isencao"],
  pagamentos: ["referencia", "notas"],
  inscricoes: ["email", "telefone", "mensagem"],
  graduacoes_atletas: ["notas"],
  exames_graduacao: ["notas"],
  patrocinios_valores: ["contrapartidas"],
  instrucoes_pagamento: ["instrucoes"],
  utilizadores: ["email"],
};

/** Scopes with their own allowlist (backoffice page «Acessos do assistente»). */
export const ASSISTANT_SCOPES = ["public", "SUPER_ADMIN", "ADMIN", "PRESIDENT", "EDITOR"] as const;

const euros = (expr: string) => `ROUND((${expr})::numeric / 100, 2)`;

/** name → SELECT body (without CREATE VIEW). */
export const ASSISTANT_ADMIN_VIEW_SQL: Record<string, string> = {
  atletas: `
    SELECT m."id" AS id, m."fullName" AS nome, m."memberNumber" AS numero_socio,
           m."isAthlete" AS e_atleta, m."isMember" AS e_socio, m."status"::text AS estado,
           EXTRACT(YEAR FROM m."birthDate")::int AS ano_nascimento, m."joinedAt" AS data_entrada,
           m."trainingPlanId" AS plano_treino_id, m."membershipPlanId" AS plano_socio_id,
           m."createdAt" AS criado_em,
           m."birthDate" AS data_nascimento, m."nif" AS nif, m."citizenCardNumber" AS cartao_cidadao,
           m."email" AS email, m."phone" AS telefone, m."address" AS morada,
           m."guardianName" AS enc_educacao_nome, m."guardianPhone" AS enc_educacao_telefone,
           m."guardianEmail" AS enc_educacao_email, m."notes" AS notas
    FROM public."Member" m`,
  atleta_modalidades: `
    SELECT mm."memberId" AS atleta_id, mm."modalityId" AS modalidade_id,
           mm."startedAt" AS inicio, mm."endedAt" AS fim
    FROM public."MemberModality" mm`,
  cobrancas: `
    SELECT c."id" AS id, c."memberId" AS atleta_id, c."planId" AS plano_id, c."kind"::text AS tipo,
           c."period" AS periodo, ${euros(`c."amountCents"`)} AS valor_euros,
           ${euros(`COALESCE(p.pago, 0)`)} AS pago_euros,
           CASE WHEN c."status" = 'WAIVED' THEN 0::numeric
                ELSE ${euros(`GREATEST(c."amountCents" - COALESCE(p.pago, 0), 0)`)} END AS em_falta_euros,
           c."dueDate" AS vencimento, c."status"::text AS estado, c."amountOverridden" AS valor_ajustado,
           c."waiverReason"::text AS motivo_isencao, c."createdAt" AS criado_em,
           c."overrideReason" AS motivo_ajuste, c."waivedReason" AS nota_isencao
    FROM public."Charge" c
    LEFT JOIN (
      SELECT "chargeId", SUM("amountCents") AS pago FROM public."Payment" GROUP BY "chargeId"
    ) p ON p."chargeId" = c."id"`,
  pagamentos: `
    SELECT p."id" AS id, p."chargeId" AS cobranca_id, p."memberId" AS atleta_id,
           ${euros(`p."amountCents"`)} AS valor_euros, p."method"::text AS metodo,
           p."paidAt" AS pago_em, p."createdAt" AS criado_em,
           p."reference" AS referencia, p."notes" AS notas
    FROM public."Payment" p`,
  planos: `
    SELECT pl."id" AS id, pl."name" AS nome, pl."kind"::text AS tipo, pl."billingCycle"::text AS ciclo,
           ${euros(`pl."amountCents"`)} AS valor_euros, pl."dueDay"::int AS dia_vencimento,
           pl."isPublic" AS publico, pl."active" AS ativo, pl."sortOrder" AS ordem
    FROM public."Plan" pl`,
  grupos_preco: `
    SELECT g."id" AS id, g."name" AS nome, ${euros(`g."monthlyPriceCents"`)} AS mensalidade_euros,
           ${euros(`g."addOnPriceCents"`)} AS adicional_euros, g."active" AS ativo,
           g."amountPendingConfirmation" AS valor_por_confirmar, g."sortOrder" AS ordem
    FROM public."PriceGroup" g`,
  inscricoes: `
    SELECT e."id" AS id, CASE WHEN e."erasedAt" IS NULL THEN e."name" END AS nome,
           e."status"::text AS estado, e."privacyConsent" AS consentimento,
           (e."erasedAt" IS NOT NULL) AS apagada, e."createdAt" AS criado_em,
           e."email" AS email, e."phone" AS telefone, e."message" AS mensagem
    FROM public."Enrollment" e`,
  graduacoes: `
    SELECT r."id"::text AS id, r."modalityId" AS modalidade_id, r."name" AS nome, r."sortOrder" AS ordem
    FROM public."GraduationRank" r`,
  graduacoes_atletas: `
    SELECT g."memberId" AS atleta_id, g."modalityId" AS modalidade_id,
           g."currentRankId"::text AS graduacao_id, g."promotedAt" AS promovido_em,
           g."showOnPublicPage" AS mostrar_no_site, g."notes" AS notas
    FROM public."MemberGraduation" g`,
  exames_graduacao: `
    SELECT s."id"::text AS id, s."modalityId" AS modalidade_id, s."title" AS titulo,
           s."examDate" AS data_exame, s."examTime" AS hora, s."location" AS local,
           ${euros(`s."priceCents"`)} AS preco_euros, s."status" AS estado, s."notes" AS notas
    FROM public."GraduationSession" s`,
  modalidades: `
    SELECT mo."id" AS id, mo."name" AS nome, mo."slug" AS slug, mo."shortDescription" AS descricao_curta,
           mo."order" AS ordem, mo."published" AS publicada, mo."featuredOnHome" AS destaque_inicio,
           mo."priceGroupId" AS grupo_preco_id
    FROM public."Modality" mo`,
  horarios: `
    SELECT t."id" AS id, t."day"::text AS dia, t."startTime" AS inicio, t."endTime" AS fim,
           t."modalityId" AS modalidade_id, t."level" AS nivel, t."note" AS nota,
           t."sortOrder" AS ordem, t."published" AS publicado
    FROM public."TrainingSlot" t`,
  horario_modalidades: `
    SELECT tm."slotId" AS horario_id, tm."modalityId" AS modalidade_id
    FROM public."TrainingSlotModality" tm`,
  excecoes_horario: `
    SELECT x."id" AS id, x."startDate" AS data_inicio, x."endDate" AS data_fim, x."kind"::text AS tipo,
           x."title" AS titulo, x."note" AS nota, x."specialStartTime" AS hora_inicio,
           x."specialEndTime" AS hora_fim, x."published" AS publicada
    FROM public."ScheduleException" x`,
  pessoas: `
    SELECT pe."id" AS id, pe."role"::text AS funcao, pe."name" AS nome, pe."modalityId" AS modalidade_id,
           pe."weightKg" AS peso_kg, array_to_string(pe."titles", '; ') AS titulos,
           pe."yearsExperience" AS anos_experiencia, pe."rank" AS graduacao,
           pe."championsSinceYear" AS campeao_desde, pe."published" AS publicada,
           pe."publicationConsent" AS consentimento_publicacao, pe."featuredOnHome" AS destaque_inicio,
           pe."sortOrder" AS ordem
    FROM public."Person" pe`,
  pessoa_modalidades: `
    SELECT pm."personId" AS pessoa_id, pm."modalityId" AS modalidade_id
    FROM public."PersonModality" pm`,
  percursos: `
    SELECT ms."id" AS id, ms."personId" AS pessoa_id, ms."year" AS ano, ms."title" AS titulo,
           ms."detail" AS detalhe, ms."highlight" AS destaque, ms."sortOrder" AS ordem
    FROM public."PersonMilestone" ms`,
  eventos: `
    SELECT ev."id" AS id, ev."title" AS titulo, ev."date" AS data, ev."location" AS local,
           ev."opponent" AS adversario, ev."result" AS resultado, ev."published" AS publicado
    FROM public."Event" ev`,
  noticias: `
    SELECT po."id" AS id, po."title" AS titulo, po."slug" AS slug, po."excerpt" AS resumo,
           po."published" AS publicada, po."publishedAt" AS publicada_em, po."createdAt" AS criada_em
    FROM public."Post" po`,
  galeria_albuns: `
    SELECT a."id" AS id, a."name" AS nome, a."slug" AS slug, a."sortOrder" AS ordem,
           (SELECT COUNT(*) FROM public."GalleryItem" gi WHERE gi."albumId" = a."id")::int AS fotos,
           (SELECT COUNT(*) FROM public."GalleryItem" gi WHERE gi."albumId" = a."id" AND gi."published")::int
             AS fotos_publicadas
    FROM public."GalleryAlbum" a`,
  galeria_fotos: `
    SELECT gi."id" AS id, gi."albumId" AS album_id, gi."alt" AS descricao, gi."published" AS publicada,
           gi."sortOrder" AS ordem, gi."createdAt" AS criada_em
    FROM public."GalleryItem" gi`,
  faq: `
    SELECT f."id" AS id, f."question" AS pergunta, f."answer" AS resposta, f."category" AS categoria,
           f."order" AS ordem, f."published" AS publicada
    FROM public."FaqItem" f`,
  patrocinadores: `
    SELECT sp."id" AS id, sp."name" AS nome, sp."tier"::text AS escalao, sp."websiteUrl" AS site,
           sp."active" AS ativo, sp."startsAt" AS inicio, sp."endsAt" AS fim, sp."order" AS ordem
    FROM public."Sponsor" sp`,
  patrocinios_valores: `
    SELECT sp."id" AS patrocinador_id, sp."name" AS nome, ${euros(`sp."amountCents"`)} AS valor_euros,
           sp."active" AS ativo, sp."counterpartNotes" AS contrapartidas
    FROM public."Sponsor" sp`,
  instrucoes_pagamento: `
    SELECT b."paymentInstructions" AS instrucoes, b."whatsappGroupName" AS grupo_whatsapp
    FROM public."BillingSettings" b`,
  utilizadores: `
    SELECT u."id" AS id, u."name" AS nome, u."role"::text AS funcao, u."active" AS ativo,
           u."createdAt" AS criado_em, u."email" AS email
    FROM public."user" u`,
  historia: `
    SELECT h."id" AS id, h."year" AS ano, h."title" AS titulo, h."body" AS texto, h."sortOrder" AS ordem
    FROM public."HistoryMilestone" h`,
  associacao: `
    SELECT ap."id" AS id, ap."title" AS titulo, ap."category" AS categoria, ap."eventDate" AS data_evento,
           ap."eventTimeLabel" AS hora, ap."description" AS descricao, ap."published" AS publicado,
           ap."order" AS ordem
    FROM public."AssociationPost" ap`,
};

const PUBLIC_PERSON = `pe."published" AND pe."publicationConsent"`;

export const ASSISTANT_PUBLIC_VIEW_SQL: Record<string, string> = {
  modalidades: `
    SELECT mo."id" AS id, mo."name" AS nome, mo."slug" AS slug, mo."shortDescription" AS descricao_curta,
           mo."description" AS descricao, mo."order" AS ordem
    FROM public."Modality" mo WHERE mo."published"`,
  horarios: `
    SELECT t."id" AS id, t."day"::text AS dia, t."startTime" AS inicio, t."endTime" AS fim,
           t."modalityId" AS modalidade_id, t."level" AS nivel, t."note" AS nota, t."sortOrder" AS ordem
    FROM public."TrainingSlot" t WHERE t."published"`,
  horario_modalidades: `
    SELECT tm."slotId" AS horario_id, tm."modalityId" AS modalidade_id
    FROM public."TrainingSlotModality" tm
    JOIN public."TrainingSlot" t ON t."id" = tm."slotId" AND t."published"
    JOIN public."Modality" mo ON mo."id" = tm."modalityId" AND mo."published"`,
  excecoes_horario: `
    SELECT x."id" AS id, x."startDate" AS data_inicio, x."endDate" AS data_fim, x."kind"::text AS tipo,
           x."title" AS titulo, x."note" AS nota, x."specialStartTime" AS hora_inicio,
           x."specialEndTime" AS hora_fim
    FROM public."ScheduleException" x WHERE x."published"`,
  planos: `
    SELECT pl."id" AS id, pl."name" AS nome, pl."description" AS descricao, pl."billingCycle"::text AS ciclo,
           ${euros(`pl."amountCents"`)} AS valor_euros, pl."sortOrder" AS ordem
    FROM public."Plan" pl WHERE pl."active" AND pl."isPublic" AND pl."kind" = 'TRAINING'`,
  precos: `
    SELECT g."id" AS id, g."name" AS nome, ${euros(`g."monthlyPriceCents"`)} AS mensalidade_euros,
           ${euros(`g."addOnPriceCents"`)} AS adicional_euros, g."sortOrder" AS ordem
    FROM public."PriceGroup" g
    WHERE g."active" AND NOT g."amountPendingConfirmation" AND g."monthlyPriceCents" > 0`,
  pessoas: `
    SELECT pe."id" AS id, pe."role"::text AS funcao, pe."name" AS nome, pe."modalityId" AS modalidade_id,
           pe."weightKg" AS peso_kg, array_to_string(pe."titles", '; ') AS titulos,
           pe."yearsExperience" AS anos_experiencia, pe."rank" AS graduacao,
           pe."championsSinceYear" AS campeao_desde, pe."sortOrder" AS ordem
    FROM public."Person" pe WHERE ${PUBLIC_PERSON}`,
  pessoa_modalidades: `
    SELECT pm."personId" AS pessoa_id, pm."modalityId" AS modalidade_id
    FROM public."PersonModality" pm
    JOIN public."Person" pe ON pe."id" = pm."personId" AND ${PUBLIC_PERSON}`,
  percursos: `
    SELECT ms."id" AS id, ms."personId" AS pessoa_id, ms."year" AS ano, ms."title" AS titulo,
           ms."detail" AS detalhe, ms."highlight" AS destaque, ms."sortOrder" AS ordem
    FROM public."PersonMilestone" ms
    JOIN public."Person" pe ON pe."id" = ms."personId" AND ${PUBLIC_PERSON}`,
  eventos: `
    SELECT ev."id" AS id, ev."title" AS titulo, ev."date" AS data, ev."location" AS local,
           ev."description" AS descricao, ev."opponent" AS adversario, ev."result" AS resultado
    FROM public."Event" ev WHERE ev."published"`,
  noticias: `
    SELECT po."id" AS id, po."title" AS titulo, po."slug" AS slug, po."excerpt" AS resumo,
           po."publishedAt" AS publicada_em
    FROM public."Post" po WHERE po."published"`,
  galeria_albuns: `
    SELECT a."id" AS id, a."name" AS nome, a."slug" AS slug, a."sortOrder" AS ordem, COUNT(gi."id")::int AS fotos
    FROM public."GalleryAlbum" a
    JOIN public."GalleryItem" gi ON gi."albumId" = a."id" AND gi."published"
    GROUP BY a."id", a."name", a."slug", a."sortOrder"`,
  galeria_fotos: `
    SELECT gi."id" AS id, gi."albumId" AS album_id, gi."alt" AS descricao, gi."sortOrder" AS ordem
    FROM public."GalleryItem" gi WHERE gi."published"`,
  faq: `
    SELECT f."id" AS id, f."question" AS pergunta, f."answer" AS resposta, f."category" AS categoria,
           f."order" AS ordem
    FROM public."FaqItem" f WHERE f."published"`,
  historia: `
    SELECT h."id" AS id, h."year" AS ano, h."title" AS titulo, h."body" AS texto, h."sortOrder" AS ordem
    FROM public."HistoryMilestone" h`,
  associacao: `
    SELECT ap."id" AS id, ap."title" AS titulo, ap."category" AS categoria, ap."eventDate" AS data_evento,
           ap."eventTimeLabel" AS hora, ap."description" AS descricao, ap."order" AS ordem
    FROM public."AssociationPost" ap WHERE ap."published"`,
};

function createViews(schema: string, views: Record<string, string>): string[] {
  return Object.entries(views).map(
    ([name, body]) =>
      `CREATE VIEW "${schema}"."${name}" WITH (security_barrier = true) AS ${body.trim()}`,
  );
}

function grantSelect(schema: string, names: readonly string[], role: string): string {
  return `GRANT SELECT ON ${names.map((n) => `"${schema}"."${n}"`).join(", ")} TO "${role}"`;
}

export class AssistantSqlViews1769600000000 implements MigrationInterface {
  name = "AssistantSqlViews1769600000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Cluster-wide roles: idempotent and safe when two databases migrate at the same time.
    await queryRunner.query(`
      DO $$
      DECLARE r text;
      BEGIN
        FOREACH r IN ARRAY ARRAY['${ASSISTANT_ROLES.join("','")}'] LOOP
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
            BEGIN
              EXECUTE format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', r);
            EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL;
            END;
          END IF;
          -- A superuser may SET ROLE to anyone; any other owner needs the membership.
          IF NOT (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) THEN
            EXECUTE format('GRANT %I TO %I', r, current_user);
          END IF;
        END LOOP;
      END $$`);

    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS "assistant_admin"`);
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS "assistant_public"`);
    await queryRunner.query(`REVOKE ALL ON SCHEMA "assistant_admin" FROM PUBLIC`);
    await queryRunner.query(`REVOKE ALL ON SCHEMA "assistant_public" FROM PUBLIC`);

    for (const sql of createViews("assistant_admin", ASSISTANT_ADMIN_VIEW_SQL)) await queryRunner.query(sql);
    for (const sql of createViews("assistant_public", ASSISTANT_PUBLIC_VIEW_SQL)) await queryRunner.query(sql);

    // Nothing on the real tables, whatever was granted before.
    for (const role of ASSISTANT_ROLES) {
      await queryRunner.query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM "${role}"`);
    }
    await queryRunner.query(`GRANT USAGE ON SCHEMA "assistant_admin" TO "vh_assistant_admin", "vh_assistant_editor"`);
    await queryRunner.query(`GRANT USAGE ON SCHEMA "assistant_public" TO "vh_assistant_public"`);
    await queryRunner.query(
      grantSelect("assistant_admin", Object.keys(ASSISTANT_ADMIN_VIEW_SQL), "vh_assistant_admin"),
    );
    await queryRunner.query(grantSelect("assistant_admin", ASSISTANT_EDITOR_VIEWS, "vh_assistant_editor"));
    await queryRunner.query(
      grantSelect("assistant_public", Object.keys(ASSISTANT_PUBLIC_VIEW_SQL), "vh_assistant_public"),
    );

    // What each scope has turned on, inside the ceiling above. Seeded with every view and
    // every non-sensitive column; sensitive columns start off.
    await queryRunner.query(`
      CREATE TABLE "AssistantSqlScopeView" (
        "scope" varchar(20) NOT NULL,
        "viewName" varchar(64) NOT NULL,
        "enabled" boolean NOT NULL DEFAULT true,
        "columns" text[] NOT NULL DEFAULT '{}',
        "updatedByUserId" text NULL,
        "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "AssistantSqlScopeView_pkey" PRIMARY KEY ("scope", "viewName"),
        CONSTRAINT "AssistantSqlScopeView_scope_check" CHECK ("scope" IN (${ASSISTANT_SCOPES.map((x) => `'${x}'`).join(", ")}))
      )`);
    const sensitive = Object.entries(ASSISTANT_SENSITIVE_COLUMNS).flatMap(([view, cols]) =>
      cols.map((c) => `'${view}.${c}'`),
    );
    const seed = (scopes: readonly string[], schema: string, views: readonly string[]) => `
      INSERT INTO "AssistantSqlScopeView" ("scope", "viewName", "enabled", "columns")
      SELECT s.scope, c.table_name, true,
             COALESCE(array_agg(c.column_name::text ORDER BY c.ordinal_position)
               FILTER (WHERE NOT ((c.table_name || '.' || c.column_name) = ANY (ARRAY[${sensitive.join(", ")}]::text[]))),
               '{}')
      FROM information_schema.columns c
      CROSS JOIN (VALUES ${scopes.map((x) => `('${x}')`).join(", ")}) AS s(scope)
      WHERE c.table_schema = '${schema}' AND c.table_name IN (${views.map((v) => `'${v}'`).join(", ")})
      GROUP BY s.scope, c.table_name`;
    await queryRunner.query(
      seed(["SUPER_ADMIN", "ADMIN", "PRESIDENT"], "assistant_admin", Object.keys(ASSISTANT_ADMIN_VIEW_SQL)),
    );
    await queryRunner.query(seed(["EDITOR"], "assistant_admin", ASSISTANT_EDITOR_VIEWS));
    await queryRunner.query(seed(["public"], "assistant_public", Object.keys(ASSISTANT_PUBLIC_VIEW_SQL)));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "AssistantSqlScopeView"`);
    await queryRunner.query(`DROP SCHEMA IF EXISTS "assistant_public" CASCADE`);
    await queryRunner.query(`DROP SCHEMA IF EXISTS "assistant_admin" CASCADE`);
    // Another database of the same cluster may still use the roles: keep them in that case.
    await queryRunner.query(`
      DO $$
      DECLARE r text;
      BEGIN
        FOREACH r IN ARRAY ARRAY['${ASSISTANT_ROLES.join("','")}'] LOOP
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
            BEGIN
              EXECUTE format('DROP ROLE %I', r);
            EXCEPTION WHEN dependent_objects_still_exist THEN
              RAISE NOTICE 'Role % still used by another database; kept.', r;
            END;
          END IF;
        END LOOP;
      END $$`);
  }
}
