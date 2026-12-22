import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AssociationMenuSheet } from "@/components/association-menu-sheet";
import { isMenuSlug } from "@/lib/association-menu";
import { loadAssociationMenuPageData } from "../load-menu";
import { getBrandConfig } from "@vh/shared";

/** One category of the table menu (/associacao/ementa/bebidas), e.g. from a category QR code. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ categoria: string }> };

async function findCategory(slug: string) {
  const data = await loadAssociationMenuPageData();
  const category = isMenuSlug(slug) ? data.menu.categories.find((c) => c.slug === slug) : undefined;
  if (!category) notFound();
  return { data, category };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { categoria } = await params;
  const { category } = await findCategory(categoria);
  return {
    title: `${category.name} · Ementa`,
    description: category.subtitle ?? `${category.name} na ementa do bar da ${getBrandConfig().associationName}.`,
  };
}

export default async function AssociationMenuCategoryPage({ params }: Props) {
  const { categoria } = await params;
  const { data, category } = await findCategory(categoria);
  return <AssociationMenuSheet {...data} initialCategorySlug={category.slug} />;
}
