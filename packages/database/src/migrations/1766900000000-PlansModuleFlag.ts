import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Optional «plans» module (training plans for athletes), off by default. Only the flag row:
 * plans and Member."trainingPlanId" are left exactly as they are.
 */
export class PlansModuleFlag1766900000000 implements MigrationInterface {
  name = "PlansModuleFlag1766900000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "ModuleFlag" ("key", "enabled", "updatedAt")
      VALUES ('plans', false, CURRENT_TIMESTAMP)
      ON CONFLICT ("key") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "ModuleFlag" WHERE "key" = 'plans'`);
  }
}
