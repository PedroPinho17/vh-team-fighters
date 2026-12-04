import type { MigrationInterface, QueryRunner } from "typeorm";

type SeedLabel = { key: string; locale: "en" | "es" | "fr"; value: string };

const SEEDED_KEYS = [
  "home",
  "club",
  "history",
  "coaches",
  "fighters",
  "sponsors",
  "modalities",
  "schedule",
  "news_group",
  "news",
  "events",
  "gallery",
  "association",
  "contact",
] as const;

const SEEDED_LABELS: readonly SeedLabel[] = [
  { key: "home", locale: "en", value: "Home" },
  { key: "home", locale: "es", value: "Inicio" },
  { key: "home", locale: "fr", value: "Accueil" },
  { key: "club", locale: "en", value: "The Club" },
  { key: "club", locale: "es", value: "El Club" },
  { key: "club", locale: "fr", value: "Le Club" },
  { key: "history", locale: "en", value: "History" },
  { key: "history", locale: "es", value: "Historia" },
  { key: "history", locale: "fr", value: "Histoire" },
  { key: "coaches", locale: "en", value: "Coaches" },
  { key: "coaches", locale: "es", value: "Entrenadores" },
  { key: "coaches", locale: "fr", value: "Coaches" },
  { key: "fighters", locale: "en", value: "Fighters" },
  { key: "fighters", locale: "es", value: "Luchadores" },
  { key: "fighters", locale: "fr", value: "Combattants" },
  { key: "sponsors", locale: "en", value: "Sponsors" },
  { key: "sponsors", locale: "es", value: "Patrocinadores" },
  { key: "sponsors", locale: "fr", value: "Sponsors" },
  { key: "modalities", locale: "en", value: "Classes" },
  { key: "modalities", locale: "es", value: "Modalidades" },
  { key: "modalities", locale: "fr", value: "Disciplines" },
  { key: "schedule", locale: "en", value: "Schedule" },
  { key: "schedule", locale: "es", value: "Horarios" },
  { key: "schedule", locale: "fr", value: "Horaires" },
  { key: "news_group", locale: "en", value: "Newsroom" },
  { key: "news_group", locale: "es", value: "Novedades" },
  { key: "news_group", locale: "fr", value: "Actualités" },
  { key: "news", locale: "en", value: "News" },
  { key: "news", locale: "es", value: "Noticias" },
  { key: "news", locale: "fr", value: "Actualités" },
  { key: "events", locale: "en", value: "Events" },
  { key: "events", locale: "es", value: "Eventos" },
  { key: "events", locale: "fr", value: "Événements" },
  { key: "gallery", locale: "en", value: "Gallery" },
  { key: "gallery", locale: "es", value: "Galeria" },
  { key: "gallery", locale: "fr", value: "Galerie" },
  { key: "association", locale: "en", value: "Association" },
  { key: "association", locale: "es", value: "Asociación" },
  { key: "association", locale: "fr", value: "Association" },
  { key: "contact", locale: "en", value: "Contact" },
  { key: "contact", locale: "es", value: "Contacto" },
  { key: "contact", locale: "fr", value: "Contact" },
] as const;

export class NavItemManualLabels1766300000000 implements MigrationInterface {
  name = "NavItemManualLabels1766300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const label of SEEDED_LABELS) {
      await queryRunner.query(
        `INSERT INTO "ContentTranslation"
          ("id", "entityType", "entityId", "field", "locale", "value", "source", "sourceHash", "updatedAt", "updatedBy")
         SELECT $1, 'nav_item', ni."id", 'label', $2, $3, 'manual', repeat('0', 64), CURRENT_TIMESTAMP, NULL
         FROM "NavItem" ni
         WHERE ni."key" = $4
         ON CONFLICT ("entityType", "entityId", "field", "locale") DO NOTHING`,
        [`nav_item_label_${label.key}_${label.locale}`, label.locale, label.value, label.key],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "ContentTranslation" ct
       USING "NavItem" ni
       WHERE ct."entityType" = 'nav_item'
         AND ct."field" = 'label'
         AND ct."source" = 'manual'
         AND ct."locale" IN ('en', 'es', 'fr')
         AND ni."id" = ct."entityId"
         AND ni."key" = ANY($1::text[])`,
      [SEEDED_KEYS],
    );
  }
}
