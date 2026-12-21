/**
 * Demo digital menu for the association bar, used by the seed only when the menu is empty.
 * Prices in cents; `available: false` shows the dish as «Esgotado».
 */
export type AssociationMenuSeedItem = {
  name: string;
  priceCents: number;
  description?: string;
  available?: boolean;
  featured?: boolean;
};

export type AssociationMenuSeedCategory = {
  name: string;
  slug: string;
  subtitle?: string;
  compact?: boolean;
  items: AssociationMenuSeedItem[];
};

export const ASSOCIATION_MENU_SEED: readonly AssociationMenuSeedCategory[] = [
  {
    name: "Pratos do dia",
    slug: "pratos-do-dia",
    subtitle: "Almoço e jantar, até esgotar.",
    items: [
      {
        name: "Prego em prato",
        priceCents: 1150,
        description: "Bife da vazia grelhado, queijo, fiambre, ovo estrelado, batata frita caseira e arroz.",
        featured: true,
      },
      {
        name: "Bifinhos de peru com cogumelos",
        priceCents: 950,
        description: "Bifinhos salteados em molho de natas e cogumelos frescos, acompanhados de puré de batata.",
        featured: true,
      },
      {
        name: "Arroz de pato à antiga",
        priceCents: 1050,
        description: "Pato desfiado no forno com chouriço tradicional e salada mista.",
        available: false,
        featured: true,
      },
    ],
  },
  {
    name: "Sextas-feiras",
    slug: "sextas-feiras",
    subtitle: "Só às sextas, a partir das 19h30.",
    items: [
      {
        name: "Francesinha à Associação",
        priceCents: 1500,
        description:
          "Bife de novilho, linguiça, salsicha fresca, fiambre, queijo derretido, ovo e molho caseiro com batata frita.",
      },
    ],
  },
  {
    name: "Petiscos",
    slug: "petiscos",
    items: [
      { name: "Moelas estufadas", priceCents: 650, description: "Em molho de tomate e vinho tinto, com pão." },
      { name: "Pica-pau de vitela", priceCents: 900, description: "Vitela salteada com alho, pickles e molho de cerveja." },
    ],
  },
  {
    name: "Bebidas",
    slug: "bebidas",
    compact: true,
    items: [
      { name: "Imperial", priceCents: 150 },
      { name: "Água 0,5 L", priceCents: 120, description: "Com ou sem gás." },
      { name: "Vinho da casa (jarro)", priceCents: 500, description: "Tinto ou branco, 0,5 L." },
    ],
  },
  {
    name: "Sobremesas",
    slug: "sobremesas",
    subtitle: "Feitas cá em casa.",
    compact: true,
    items: [
      { name: "Mousse de chocolate caseira", priceCents: 300 },
      { name: "Pudim Abade de Priscos", priceCents: 350 },
    ],
  },
];
