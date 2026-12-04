import { Inject, Logger } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import type { Job } from "bullmq";
import { isKnownEntityType } from "@vh/shared";
import {
  CONTENT_TRANSLATION_REFRESH_QUEUE,
  type ContentTranslationRefreshJob,
} from "./content-translation-refresh.constants";
import { ContentTranslationsService } from "./content-translations.service";

/** Regenerates only the stale DeepL rows of an entity (never a manual override). */
@Processor(CONTENT_TRANSLATION_REFRESH_QUEUE)
export class ContentTranslationRefreshProcessor extends WorkerHost {
  private readonly logger = new Logger(ContentTranslationRefreshProcessor.name);

  constructor(
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
  ) {
    super();
  }

  async process(job: Job<ContentTranslationRefreshJob>): Promise<void> {
    const { entityType, entityId } = job.data ?? ({} as Partial<ContentTranslationRefreshJob>);
    if (!isKnownEntityType(entityType) || typeof entityId !== "string" || !entityId) return;
    const result = await this.translations.refreshStaleDeepl(entityType, entityId);
    if (result.refreshed > 0) {
      this.logger.log(`${result.refreshed} tradução(ões) DeepL atualizada(s) em ${entityType}.`);
    }
  }
}
