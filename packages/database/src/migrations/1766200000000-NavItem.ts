import type { MigrationInterface, QueryRunner } from "typeorm";
import { DEFAULT_NAV_SEED } from "../nav-seed";

/**
 * CMS-managed public navigation menu. The table is seeded with the current public IA
 * (História first under «O Clube») only when it is empty, so re-running never duplicates
 * or overwrites items an admin already edited.
 */
export class NavItem1766200000000 implements MigrationInterface {
  name = "NavItem1766200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "NavItem" (
        "id" TEXT NOT NULL,
        "key" TEXT NOT NULL,
        "parentId" TEXT NULL,
        "href" TEXT NULL,
        "label" TEXT NOT NULL,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "visible" BOOLEAN NOT NULL DEFAULT true,
        "openInNewTab" BOOLEAN NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "NavItem_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "NavItem_parentId_fkey" FOREIGN KEY ("parentId")
          REFERENCES "NavItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "NavItem_key_key" ON "NavItem" ("key")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "NavItem_parentId_idx" ON "NavItem" ("parentId")`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "NavItem_parentId_sortOrder_idx" ON "NavItem" ("parentId", "sortOrder")`,
    );

    const rows = (await queryRunner.query(`SELECT COUNT(*)::int AS "count" FROM "NavItem"`)) as
      | Array<{ count: number | string }>
      | undefined;
    if (Number(rows?.[0]?.count ?? 0) > 0) return;

    // Parents come before their children in DEFAULT_NAV_SEED, so the FK is always satisfied.
    for (const row of DEFAULT_NAV_SEED) {
      await queryRunner.query(
        `INSERT INTO "NavItem" ("id", "key", "parentId", "href", "label", "sortOrder", "visible", "openInNewTab", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, true, false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         ON CONFLICT DO NOTHING`,
        [row.id, row.key, row.parentId, row.href, row.label, row.sortOrder],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "ContentTranslation" WHERE "entityType" = 'nav_item'`);
    await queryRunner.query(`DROP INDEX IF EXISTS "NavItem_parentId_sortOrder_idx"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "NavItem_parentId_idx"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "NavItem_key_key"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "NavItem"`);
  }
}
