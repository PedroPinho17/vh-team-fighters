import type { Metadata } from "next";
import { AssociationMenuSheet } from "@/components/association-menu-sheet";
import { loadAssociationMenuPageData } from "./load-menu";

/**
 * Table menu reached from the QR code. Outside the (site) group on purpose: no club header,
 * footer or chat, only the menu sheet (fonts and colours come from the root layout). Opens on
 * the first category; each category also has its own address (./[categoria]).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ementa",
  description: "Pratos do dia, petiscos, bebidas e sobremesas do bar da Associação VH Team Fighters.",
};

export default async function AssociationMenuPage() {
  const data = await loadAssociationMenuPageData();
  return <AssociationMenuSheet {...data} />;
}
