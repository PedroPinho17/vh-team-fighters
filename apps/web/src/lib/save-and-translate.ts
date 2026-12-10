import type { SiteTag } from "@/lib/cache-tags";
import {
  generateTranslations,
  saveAndTranslateSummary,
  saveButTranslateFailed,
  translationTagsForEntity,
  type ContentEntityType,
} from "@/lib/content-translations";
import { revalidateSite } from "@/lib/revalidate-site";

async function publish(tags: readonly SiteTag[]): Promise<void> {
  try {
    await revalidateSite([...tags]);
  } catch {
    /* soft: PT is already saved */
  }
}

export type SaveAndTranslateOutcome = {
  /** Portuguese save succeeded. */
  saved: boolean;
  /** Automatic translation ran without error (may have generated 0 fields). */
  translated: boolean;
  message: string;
  entityId: string | null;
  tags: string[];
};

/**
 * Save Portuguese content, then generate missing/stale DeepL translations (never overwrites
 * manual). Always keeps the PT save when translation fails.
 */
export async function saveAndTranslate(opts: {
  entityType: ContentEntityType;
  /** Persist PT; return the saved entity id (create or update). */
  save: () => Promise<string>;
}): Promise<SaveAndTranslateOutcome> {
  const entityId = await opts.save();
  const baseTags = [...translationTagsForEntity(opts.entityType)];
  try {
    const result = await generateTranslations({
      entityType: opts.entityType,
      entityId,
      overwriteManual: false,
    });
    const tags = [...new Set([...baseTags, ...result.tags])] as SiteTag[];
    await publish(tags);
    return {
      saved: true,
      translated: true,
      message: saveAndTranslateSummary(result.generated),
      entityId,
      tags,
    };
  } catch (err) {
    await publish(baseTags);
    const reason = err instanceof Error ? err.message : "erro desconhecido";
    return {
      saved: true,
      translated: false,
      message: saveButTranslateFailed(reason),
      entityId,
      tags: baseTags,
    };
  }
}
