import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AssociationMenuSheet } from "@/components/association-menu-sheet";
import { publicGet } from "@/lib/api";
import type { PublicMenu } from "@/lib/association-menu";
import { getPublicModules } from "@/lib/modules";
import { mediaUrl } from "@/lib/utils";

/**
 * Table menu reached from the QR code. Outside the (site) group on purpose: no club header,
 * footer or chat, only the menu sheet (fonts and colours come from the root layout).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ementa",
  description: "Pratos do dia, petiscos, bebidas e sobremesas do bar da Associação VH Team Fighters.",
};

const EMPTY_MENU: PublicMenu = { clubName: null, associationLogoKey: null, updatedAt: null, categories: [] };

export default async function AssociationMenuPage() {
  const modules = await getPublicModules();
  if (!modules.association_menu) notFound();

  const menu = await publicGet<PublicMenu>("/api/public/associacao/ementa").catch(() => EMPTY_MENU);
  const logoUrl = mediaUrl(menu.associationLogoKey) ?? "/logo.png";
  const back = modules.association
    ? { href: "/associacao", label: "Voltar à Associação" }
    : { href: "/", label: "Visitar o site do clube" };

  return <AssociationMenuSheet menu={menu} logoUrl={logoUrl} backHref={back.href} backLabel={back.label} />;
}
