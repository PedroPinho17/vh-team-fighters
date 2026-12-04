import { createHash } from "node:crypto";
import type { MigrationInterface, QueryRunner } from "typeorm";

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

type SeedLabel = { key: (typeof SEEDED_KEYS)[number]; locale: "en" | "es" | "fr"; value: string };

/** Frozen PT labels from the NavItem seed at migration time — used for sourceHash and the label-match guard. */
const FROZEN_PT_LABELS: Readonly<Record<(typeof SEEDED_KEYS)[number], string>> = {
  home: "Início",
  club: "O Clube",
  history: "História",
  coaches: "Coaches",
  fighters: "Lutadores",
  sponsors: "Patrocinadores",
  modalities: "Modalidades",
  schedule: "Horários",
  news_group: "Novidades",
  news: "Notícias",
  events: "Eventos",
  gallery: "Galeria",
  association: "Associação",
  contact: "Contactos",
};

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
  { key: "gallery", locale: "es", value: "Galería" },
  { key: "gallery", locale: "fr", value: "Galerie" },
  { key: "association", locale: "en", value: "Association" },
  { key: "association", locale: "es", value: "Asociación" },
  { key: "association", locale: "fr", value: "Association" },
  { key: "contact", locale: "en", value: "Contact" },
  { key: "contact", locale: "es", value: "Contacto" },
  { key: "contact", locale: "fr", value: "Contact" },
] as const;

/**
 * Same algorithm as apps/api content-hash.hashSourceText (SHA-256 of NFC-trimmed text).
 * Inlined so the migration never imports app packages.
 */
function hashSourceText(pt: string): string {
  return createHash("sha256").update(pt.normalize("NFC").trim(), "utf8").digest("hex");
}

export class NavItemManualLabels1766300000000 implements MigrationInterface {
  name = "NavItemManualLabels1766300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const label of SEEDED_LABELS) {
      const ptLabel = FROZEN_PT_LABELS[label.key];
      const sourceHash = hashSourceText(ptLabel);
      await queryRunner.query(
        `INSERT INTO "ContentTranslation"
          ("id", "entityType", "entityId", "field", "locale", "value", "source", "sourceHash", "updatedAt", "updatedBy")
         SELECT $1, 'nav_item', ni."id", 'label', $2, $3, 'manual', $4, CURRENT_TIMESTAMP, NULL
         FROM "NavItem" ni
         WHERE ni."key" = $5 AND ni."label" = $6
         ON CONFLICT ("entityType", "entityId", "field", "locale") DO NOTHING`,
        [
          `nav_item_label_${label.key}_${label.locale}`,
          label.locale,
          label.value,
          sourceHash,
          label.key,
          ptLabel,
        ],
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
