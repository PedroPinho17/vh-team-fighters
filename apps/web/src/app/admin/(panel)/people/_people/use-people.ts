"use client";

import { adminFetch } from "@/lib/admin-api";
import { confirmDanger } from "@/lib/admin-dialog";
import { buildDeleteConfirm } from "@/lib/admin-delete";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import type { Person } from "./types";
import { countFeatured } from "./utils";
import { usePeopleData } from "./use-people-data";
import { usePersonForm } from "./use-person-form";

/** State and actions of Lutadores / Treinadores; the parts in this folder render it. */
export function usePeople() {
  const base = usePeopleData();
  const personForm = usePersonForm(base);
  const { refreshTranslationSummary, people, run, runLoad, load, editingId, resetForm } = { ...base, ...personForm };

  async function toggleHome(person: Person, next: boolean) {
    const ok = await run(
      () =>
        adminFetch(`/api/admin/people/${person.id}/home`, {
          method: "PATCH",
          body: JSON.stringify({ featuredOnHome: next }),
        }),
      {
        tags: ADMIN_AREA_TAGS.people,
        message: next
          ? `«${person.name}» passa a aparecer na página inicial.`
          : `«${person.name}» deixa de aparecer na página inicial.`,
      },
    );
    if (ok) await load().catch(console.error);
  }

  async function remove(id: string, label: string) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(label, "esta pessoa") }))) return;
    const ok = await run(() => adminFetch(`/api/admin/people/${id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.people,
      kind: "delete",
    });
    if (ok) {
      void refreshTranslationSummary();
      await runLoad(async () => {
        const data = await load();
        if (editingId === id) resetForm(data);
      }).catch(console.error);
    }
  }

  const featuredCoaches = countFeatured(people, "COACH");
  const featuredFighters = countFeatured(people, "FIGHTER");

  return {
    ...base,
    ...personForm,
    toggleHome,
    remove,
    featuredCoaches,
    featuredFighters,
  };
}

export type PeopleState = ReturnType<typeof usePeople>;
