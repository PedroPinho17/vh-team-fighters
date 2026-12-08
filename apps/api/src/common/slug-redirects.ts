import type { Repository } from "typeorm";
import type { SlugRedirect } from "@vh/database";

export type SlugTarget = "modality" | "post";

const COLUMN: Record<SlugTarget, "modalityId" | "postId"> = {
  modality: "modalityId",
  post: "postId",
};

/**
 * Keeps the previous slug of a modality / post so old links still work. Call after the new
 * slug is saved. A redirect for the new slug is dropped (that address is live again), and an
 * older redirect from the same old slug is replaced, so each old slug points to one target.
 * Chains (a → b → c) need no rewrite: every row points to the entity, never to a slug.
 */
export async function rememberSlugChange(
  redirects: Repository<SlugRedirect>,
  target: SlugTarget,
  id: string,
  oldSlug: string | null | undefined,
  newSlug: string | null | undefined,
): Promise<void> {
  const before = oldSlug?.trim();
  const after = newSlug?.trim();
  if (!before || !after || before === after) return;
  const column = COLUMN[target];
  await redirects
    .createQueryBuilder()
    .delete()
    .where(`"${column}" IS NOT NULL`)
    .andWhere(`"oldSlug" IN (:...slugs)`, { slugs: [before, after] })
    .execute();
  // save(create()) so the cuid id is assigned (BeforeInsert); insert() skips listeners.
  await redirects.save(
    redirects.create({
      oldSlug: before,
      modalityId: target === "modality" ? id : null,
      postId: target === "post" ? id : null,
    }),
  );
}

/** Entity id an old slug points to, or null. */
export async function findSlugRedirect(
  redirects: Repository<SlugRedirect>,
  target: SlugTarget,
  slug: string,
): Promise<string | null> {
  const column = COLUMN[target];
  const row = await redirects
    .createQueryBuilder("r")
    .where(`r."${column}" IS NOT NULL`)
    .andWhere(`r."oldSlug" = :slug`, { slug })
    .getOne();
  return row?.[column] ?? null;
}
