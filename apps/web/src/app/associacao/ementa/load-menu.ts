import { cache } from "react";
import { notFound } from "next/navigation";
import { publicGet } from "@/lib/api";
import { visibleMenuCategories, type PublicMenu } from "@/lib/association-menu";
import { getPublicModules } from "@/lib/modules";
import { mediaUrl } from "@/lib/utils";

const EMPTY_MENU: PublicMenu = { clubName: null, associationLogoKey: null, updatedAt: null, categories: [] };

export type AssociationMenuPageData = {
  menu: PublicMenu;
  logoUrl: string;
  backHref: string;
  backLabel: string;
};

/**
 * Everything both menu routes need: 404 when the module is off, the menu with only the
 * categories that have dishes, the logo and the way back. Cached per request, so the page and
 * its metadata share one fetch.
 */
export const loadAssociationMenuPageData = cache(async (): Promise<AssociationMenuPageData> => {
  const modules = await getPublicModules();
  if (!modules.association_menu) notFound();

  const raw = await publicGet<PublicMenu>("/api/public/associacao/ementa").catch(() => EMPTY_MENU);
  const menu = { ...raw, categories: visibleMenuCategories(raw.categories ?? []) };
  const back = modules.association
    ? { href: "/associacao", label: "Voltar à Associação" }
    : { href: "/", label: "Visitar o site do clube" };
  return { menu, logoUrl: mediaUrl(menu.associationLogoKey) ?? "/logo.png", backHref: back.href, backLabel: back.label };
});
