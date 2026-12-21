process.env.TZ = "UTC";

import "reflect-metadata";
import { config as loadEnv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createId } from "@paralleldrive/cuid2";
import {
  PRIVACY_POLICY_INTRO,
  PRIVACY_POLICY_MARKDOWN,
  PRIVACY_POLICY_SEO_DESCRIPTION,
  PRIVACY_POLICY_SEO_TITLE,
  PRIVACY_POLICY_TITLE,
} from "@vh/shared";
import { hashPassword } from "better-auth/crypto";
import { CREDENTIAL_PROVIDER_ID, credentialAccountFields } from "./credential-account";
import { AppDataSource } from "./data-source";
import { Account } from "./entities/account.entity";
import { AssociationPost } from "./entities/association-post.entity";
import { AssociationMenuCategory } from "./entities/association-menu-category.entity";
import { AssociationMenuItem } from "./entities/association-menu-item.entity";
import { ASSOCIATION_MENU_SEED } from "./association-menu-seed";
import { ContactSettings } from "./entities/contact-settings.entity";
import { Event } from "./entities/event.entity";
import { FaqItem } from "./entities/faq-item.entity";
import { BillingSettings } from "./entities/billing-settings.entity";
import { Modality } from "./entities/modality.entity";
import { PriceGroup } from "./entities/price-group.entity";
import { ModuleFlag } from "./entities/module-flag.entity";
import { PageContent } from "./entities/page-content.entity";
import { Person } from "./entities/person.entity";
import { Plan } from "./entities/plan.entity";
import { Post } from "./entities/post.entity";
import { SiteHome } from "./entities/site-home.entity";
import { SiteSettings } from "./entities/site-settings.entity";
import { TrainingSlot } from "./entities/training-slot.entity";
import { User } from "./entities/user.entity";
import {
  AssociationPostCategory,
  BillingCycle,
  MODULE_FLAG_DEFAULTS,
  MODULE_FLAG_KEYS,
  PlanKind,
  PersonRole,
  UserRole,
  WeekDay,
} from "./enums";

for (const path of [
  resolve(process.cwd(), "../../.env"),
  resolve(process.cwd(), ".env"),
]) {
  if (existsSync(path)) loadEnv({ path });
}

async function main() {
  // Better Auth looks users up by lowercased email.
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD?.trim();
  const name = process.env.ADMIN_NAME?.trim() || "Admin VH";

  if (!email) {
    throw new Error("Defina ADMIN_EMAIL no .env antes de correr o seed.");
  }
  if (!password || password.length < 12) {
    throw new Error(
      "Defina ADMIN_PASSWORD no .env (mín. 12 caracteres). Não há password por omissão.",
    );
  }
  if (/admin123/i.test(password) || password === "password" || password === "12345678") {
    throw new Error("ADMIN_PASSWORD demasiado fraca / conhecida — escolha outra.");
  }

  const ds = await AppDataSource.initialize();
  const users = ds.getRepository(User);
  const accounts = ds.getRepository(Account);
  const homes = ds.getRepository(SiteHome);
  const people = ds.getRepository(Person);
  const slots = ds.getRepository(TrainingSlot);
  const events = ds.getRepository(Event);
  const posts = ds.getRepository(Post);
  const contacts = ds.getRepository(ContactSettings);
  const moduleFlags = ds.getRepository(ModuleFlag);
  const siteSettings = ds.getRepository(SiteSettings);
  const pageContents = ds.getRepository(PageContent);
  const modalities = ds.getRepository(Modality);
  const faqItems = ds.getRepository(FaqItem);
  const associationPosts = ds.getRepository(AssociationPost);
  const menuCategories = ds.getRepository(AssociationMenuCategory);
  const menuItems = ds.getRepository(AssociationMenuItem);
  const plans = ds.getRepository(Plan);
  try {
    const passwordHash = await hashPassword(password);

    let admin = await users.findOne({ where: { email } });
    if (!admin) {
      admin = await users.save(
        users.create({
          email,
          name,
          emailVerified: true,
          role: UserRole.SUPER_ADMIN,
          mustChangePassword: true,
        }),
      );
      await accounts.save(accounts.create(credentialAccountFields(admin.id, passwordHash)));
    } else {
      admin.name = name;
      admin.role = UserRole.SUPER_ADMIN;
      admin.mustChangePassword = true;
      await users.save(admin);

      // Match on provider only, so an old account with accountId = email is corrected too.
      const existingAccount = await accounts.findOne({
        where: { userId: admin.id, providerId: CREDENTIAL_PROVIDER_ID },
      });
      await accounts.save(
        existingAccount
          ? Object.assign(existingAccount, credentialAccountFields(admin.id, passwordHash))
          : accounts.create(credentialAccountFields(admin.id, passwordHash)),
      );
    }

    if ((await homes.count()) === 0) {
      await homes.save(
        homes.create({
          heroTitle: "VH Team Fighters",
          heroSubtitle: "Kickboxing com atitude, disciplina e resultados",
          bodyText:
            "Treina com uma equipa focada em técnica, condição física e mentalidade de combate. Do iniciante ao atleta de competição.",
          ctaPrimaryLabel: "Inscreve-te",
          ctaPrimaryHref: "/contactos",
          ctaSecondaryLabel: "Ver horários",
          ctaSecondaryHref: "/horarios",
        }),
      );
    }

    if ((await people.count()) === 0) {
      await people.save([
        people.create({
          role: PersonRole.COACH,
          name: "Coach VH",
          bio: "Fundador e treinador principal. Anos de experiência em kickboxing e preparação de atletas.",
          titles: ["Treinador Principal", "Kickboxing"],
          sortOrder: 1,
          published: true,
        }),
        people.create({
          role: PersonRole.FIGHTER,
          name: "Atleta VH",
          bio: "Lutador da equipa com foco em competitividade e evolução constante.",
          weightKg: 70,
          titles: ["Kickboxing"],
          sortOrder: 1,
          published: true,
        }),
        people.create({
          role: PersonRole.FIGHTER,
          name: "Atleta Rising",
          bio: "Jovem promessa da VH Team Fighters.",
          weightKg: 63.5,
          titles: ["Amador"],
          sortOrder: 2,
          published: true,
        }),
      ]);
    }

    if ((await slots.count()) === 0) {
      await slots.save([
        slots.create({
          day: WeekDay.MONDAY,
          startTime: "19:00",
          endTime: "20:30",
          modality: "Kickboxing",
          level: "Todos os níveis",
          sortOrder: 1,
        }),
        slots.create({
          day: WeekDay.WEDNESDAY,
          startTime: "19:00",
          endTime: "20:30",
          modality: "Kickboxing",
          level: "Todos os níveis",
          sortOrder: 2,
        }),
        slots.create({
          day: WeekDay.FRIDAY,
          startTime: "18:30",
          endTime: "20:00",
          modality: "Sparring / Técnica",
          level: "Intermédio+",
          sortOrder: 3,
        }),
      ]);
    }

    if ((await events.count()) === 0) {
      await events.save(
        events.create({
          title: "Open Training Day",
          date: new Date(Date.now() + 1000 * 60 * 60 * 24 * 21),
          location: "Ginásio VH Team",
          description: "Dia aberto para novos atletas conhecerem a equipa e o treino.",
          published: true,
        }),
      );
    }

    if ((await posts.count()) === 0) {
      await posts.save(
        posts.create({
          title: "Bem-vindo à VH Team Fighters",
          slug: "bem-vindo-vh-team-fighters",
          excerpt: "O site oficial da equipa já está online.",
          body: "## Nova casa digital\n\nAcompanham eventos, horários e notícias da equipa diretamente aqui.\n\nSegue-nos no Instagram [@vhteamfighters](https://www.instagram.com/vhteamfighters).",
          published: true,
          publishedAt: new Date(),
        }),
      );
    }

    const openingHours = [
      { day: "MONDAY", open: "07:00", close: "22:00" },
      { day: "TUESDAY", open: "07:00", close: "22:00" },
      { day: "WEDNESDAY", open: "07:00", close: "22:00" },
      { day: "THURSDAY", open: "07:00", close: "22:00" },
      { day: "FRIDAY", open: "07:00", close: "22:00" },
      { day: "SATURDAY", open: "08:00", close: "19:00" },
      { day: "SUNDAY", closed: true },
    ];
    const contactData = {
      address: "R. Principal n.104, 4505-515 Lobão",
      phone: "917 673 853",
      email: "contacto@vhteamfighters.local",
      instagramUrl: "https://www.instagram.com/vhteamfighters",
      facebookUrl: "https://www.facebook.com/100063594130412",
      openingHours,
    };
    const contact = await contacts.find({ order: { createdAt: "ASC" }, take: 1 });
    if (!contact[0]) {
      await contacts.save(contacts.create(contactData));
    } else {
      Object.assign(contact[0], contactData);
      await contacts.save(contact[0]);
    }

    for (const key of MODULE_FLAG_KEYS) {
      const existing = await moduleFlags.findOneBy({ key });
      if (!existing) {
        await moduleFlags.save(
          moduleFlags.create({
            key,
            enabled: MODULE_FLAG_DEFAULTS[key],
            updatedBy: admin.id,
          }),
        );
      }
    }

    if ((await siteSettings.count()) === 0) {
      await siteSettings.save(
        siteSettings.create({
          clubName: "VH Team Fighters",
          headerBrandLine1: "VH TEAM",
          headerBrandLine2: "FIGHTERS",
          // History facts are filled in at the backoffice; never seeded.
          historyFoundedYear: null,
          historyFounderName: null,
          footerSlogan: "Kickboxing com atitude, disciplina e resultados",
          defaultSeoTitle: "VH Team Fighters",
          defaultSeoDescription:
            "Kickboxing com atitude — treinos, lutadores e eventos da VH Team Fighters.",
          navigationLinks: [
            { href: "/", label: "Início" },
            { href: "/lutadores", label: "Lutadores" },
            { href: "/coaches", label: "Coaches" },
            { href: "/horarios", label: "Horários" },
            { href: "/eventos", label: "Eventos" },
            { href: "/noticias", label: "Notícias" },
            { href: "/galeria", label: "Galeria" },
            { href: "/associacao", label: "Associação" },
            { href: "/patrocinadores", label: "Patrocinadores" },
            { href: "/contactos", label: "Contactos" },
          ],
          associationHours: "Consultar horários das noites temáticas e ementas na página da associação.",
          associationAddress: "Rua São Roque 214, 4525-099 Várzea/Canedo",
          associationInstagram: "https://www.instagram.com/associacao_vhteamfighters",
          associationWhatsapp: null,
        }),
      );
    }

    // One INSERT … ON CONFLICT DO NOTHING per key: keys added later are seeded on the
    // next run, and rows that already exist (maybe edited in the backoffice) are never touched.
    {
      const defaultPages = [
        pageContents.create({
          key: "home.team",
          title: "A equipa",
          intro: "Lutadores",
          bodyMarkdown: "Em breve: conhece os atletas da equipa.",
          seoTitle: null,
          seoDescription: null,
        }),
        pageContents.create({
          key: "home.events",
          title: "Próximos eventos",
          intro: null,
          bodyMarkdown: "Sem eventos publicados de momento.",
          seoTitle: null,
          seoDescription: null,
        }),
        pageContents.create({
          key: "contactos",
          title: "Contactos",
          intro: "Fala connosco ou deixa a tua inscrição para treinar.",
          bodyMarkdown: null,
          seoTitle: "Contactos — VH Team Fighters",
          seoDescription: "Morada, telefone e inscrição na VH Team Fighters.",
        }),
        pageContents.create({
          key: "privacidade",
          title: PRIVACY_POLICY_TITLE,
          intro: PRIVACY_POLICY_INTRO,
          bodyMarkdown: PRIVACY_POLICY_MARKDOWN,
          seoTitle: PRIVACY_POLICY_SEO_TITLE,
          seoDescription: PRIVACY_POLICY_SEO_DESCRIPTION,
        }),
        pageContents.create({
          key: "sobre",
          title: "Sobre a VH Team Fighters",
          intro: "Kickboxing com atitude, disciplina e resultados.",
          bodyMarkdown:
            "Treina com uma equipa focada em técnica, condição física e mentalidade de combate. Do iniciante ao atleta de competição.",
          seoTitle: "Sobre — VH Team Fighters",
          seoDescription: "Conhece a VH Team Fighters.",
        }),
        pageContents.create({
          key: "associacao",
          title: "Associação VH Team Fighters",
          intro: "Noites temáticas, ementas e actividades da associação.",
          bodyMarkdown: null,
          seoTitle: "Associação — VH Team Fighters",
          seoDescription: "Eventos e ementas da Associação VH Team Fighters.",
        }),
        pageContents.create({
          key: "patrocinadores",
          title: "Patrocinadores",
          intro: "Parceiros que apoiam a VH Team Fighters.",
          bodyMarkdown: null,
          seoTitle: "Patrocinadores — VH Team Fighters",
          seoDescription: "Patrocinadores oficiais da VH Team Fighters.",
        }),
        pageContents.create({
          key: "historia",
          title: "A nossa história",
          intro: "Texto de exemplo - substituir no backoffice.",
          bodyMarkdown: "Texto de exemplo - substituir no backoffice.",
          seoTitle: "História — VH Team Fighters",
          seoDescription: "A história da VH Team Fighters em Lobão.",
        }),
      ];
      for (const page of defaultPages) {
        await pageContents
          .createQueryBuilder()
          .insert()
          .into(PageContent)
          .values({ ...page, id: createId() })
          .orIgnore()
          .execute();
      }
    }

    // No HistoryMilestone rows are seeded: milestones and the founding year/founder
    // (historyFoundedYear / historyFounderName stay null) are entered at the backoffice.

    if ((await modalities.count()) === 0) {
      await modalities.save([
        modalities.create({
          slug: "boxe",
          name: "Boxe",
          shortDescription: "Técnica de mãos, ritmo e condicionamento.",
          description:
            "Treinos de boxe focados em técnica de mãos, trabalho de saco, shadow boxing e preparação física.",
          order: 1,
          published: true,
        }),
        modalities.create({
          slug: "kickboxing",
          name: "Kickboxing",
          shortDescription: "Punhos e pernas com atitude de combate.",
          description:
            "Kickboxing com ênfase em combinações, defesa, sparring controlado e mentalidade de competitividade.",
          order: 2,
          published: true,
        }),
      ]);
    }

    // Link Kickboxing slots to the catalogue when still free-text-only.
    // "Sparring / Técnica" stays without FK on purpose (admin free-text label).
    const kickboxing = await modalities.findOne({ where: { slug: "kickboxing" } });
    if (kickboxing) {
      await slots
        .createQueryBuilder()
        .update(TrainingSlot)
        .set({ modalityId: kickboxing.id })
        .where(`LOWER(TRIM(modality)) = LOWER(TRIM(:name))`, { name: kickboxing.name })
        .andWhere(`"modalityId" IS NULL`)
        .execute();
    }

    const billingSettings = ds.getRepository(BillingSettings);
    await billingSettings
      .createQueryBuilder()
      .insert()
      .into(BillingSettings)
      .values({
        id: "default",
        registrationFeeCents: 2500,
        chargeRegistrationOnReactivate: false,
        prorateFirstMonth: false,
      })
      .orIgnore()
      .execute();

    const priceGroups = ds.getRepository(PriceGroup);
    const strikingSeed = {
      id: "pg_striking",
      name: "Striking",
      monthlyPriceCents: 3500,
      addOnPriceCents: null as number | null,
      sortOrder: 1,
      active: true,
      amountPendingConfirmation: false,
    };
    const jjSeed = {
      id: "pg_jiujitsu",
      name: "Jiu Jitsu",
      monthlyPriceCents: 1500,
      addOnPriceCents: 1500,
      sortOrder: 2,
      active: true,
      amountPendingConfirmation: true,
    };
    for (const pg of [strikingSeed, jjSeed]) {
      await priceGroups
        .createQueryBuilder()
        .insert()
        .into(PriceGroup)
        .values(pg)
        .orIgnore()
        .execute();
    }

    const ensureModality = async (input: {
      slug: string;
      name: string;
      shortDescription: string;
      description: string;
      order: number;
      priceGroupId: string | null;
    }) => {
      let row = await modalities.findOne({ where: { slug: input.slug } });
      if (!row) {
        row = await modalities.save(
          modalities.create({
            slug: input.slug,
            name: input.name,
            shortDescription: input.shortDescription,
            description: input.description,
            order: input.order,
            published: true,
            priceGroupId: input.priceGroupId,
          }),
        );
      } else if (!row.priceGroupId && input.priceGroupId) {
        row.priceGroupId = input.priceGroupId;
        await modalities.save(row);
      }
      return row;
    };

    await ensureModality({
      slug: "muay-thai",
      name: "Muay Thai",
      shortDescription: "Clinch, pernas e atitude de ringue.",
      description: "Muay Thai com técnica de pernas, clinch e condicionamento.",
      order: 3,
      priceGroupId: strikingSeed.id,
    });
    await ensureModality({
      slug: "jiu-jitsu",
      name: "Jiu Jitsu",
      shortDescription: "Grappling e controlo no chão.",
      description: "Jiu-jitsu brasileiro: posições, finalizações e rolamentos.",
      order: 4,
      priceGroupId: jjSeed.id,
    });
    for (const slug of ["boxe", "kickboxing", "muay-thai", "muaythai"]) {
      await modalities
        .createQueryBuilder()
        .update(Modality)
        .set({ priceGroupId: strikingSeed.id })
        .where(`LOWER("slug") = :slug`, { slug })
        .andWhere(`"priceGroupId" IS NULL`)
        .execute();
    }
    for (const slug of ["jiu-jitsu", "jiujitsu", "bjj"]) {
      await modalities
        .createQueryBuilder()
        .update(Modality)
        .set({ priceGroupId: jjSeed.id })
        .where(`LOWER("slug") = :slug`, { slug })
        .andWhere(`"priceGroupId" IS NULL`)
        .execute();
    }

    if ((await faqItems.count()) === 0) {
      await faqItems.save([
        faqItems.create({
          question: "Preciso de experiência para começar?",
          answer:
            "Não. Temos níveis para iniciantes e atletas de competição. O importante é constância e vontade de evoluir.",
          category: "Treinos",
          order: 1,
          published: true,
        }),
        faqItems.create({
          question: "O que devo trazer no primeiro treino?",
          answer:
            "Roupa confortável para treinar, água e, se tiveres, luvas. No ginásio orientamos o restante equipamento.",
          category: "Treinos",
          order: 2,
          published: true,
        }),
        faqItems.create({
          question: "Como faço a inscrição?",
          answer:
            "Podes usar o formulário na página de contactos ou falar directamente connosco por telefone / Instagram.",
          category: "Inscrições",
          order: 3,
          published: true,
        }),
      ]);
    }

    if ((await associationPosts.count()) === 0) {
      await associationPosts.save([
        associationPosts.create({
          title: "Noite da Francesinha",
          category: AssociationPostCategory.NOITE_TEMATICA,
          eventDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 14),
          eventTimeLabel: "20h",
          description:
            "Noite temática com francesinhas. Reserva pelo WhatsApp da associação quando disponível.",
          whatsappReservationEnabled: true,
          published: true,
          order: 1,
        }),
        associationPosts.create({
          title: "Noite das Papas de Sarrabulho",
          category: AssociationPostCategory.NOITE_TEMATICA,
          eventDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 28),
          eventTimeLabel: "20h",
          description: "Tradicional noite das papas de sarrabulho na associação.",
          whatsappReservationEnabled: true,
          published: true,
          order: 2,
        }),
        associationPosts.create({
          title: "Ementa semanal",
          category: AssociationPostCategory.EMENTA,
          eventDate: null,
          eventTimeLabel: null,
          description: "Consulta a ementa atualizada nas redes da associação.",
          whatsappReservationEnabled: false,
          published: true,
          order: 3,
        }),
      ]);
    }

    if ((await menuCategories.count()) === 0) {
      for (const [categoryIndex, seedCategory] of ASSOCIATION_MENU_SEED.entries()) {
        const category = await menuCategories.save(
          menuCategories.create({
            name: seedCategory.name,
            slug: seedCategory.slug,
            subtitle: seedCategory.subtitle ?? null,
            compact: seedCategory.compact ?? false,
            sortOrder: categoryIndex + 1,
          }),
        );
        await menuItems.save(
          seedCategory.items.map((item, itemIndex) =>
            menuItems.create({
              categoryId: category.id,
              name: item.name,
              description: item.description ?? null,
              priceCents: item.priceCents,
              imageUrl: null,
              available: item.available ?? true,
              featured: item.featured ?? false,
              sortOrder: itemIndex + 1,
            }),
          ),
        );
      }
    }

    if ((await plans.count()) === 0) {
      await plans.save([
        plans.create({
          name: "Mensalidade Adulto",
          description: "Treinos regulares de boxe / kickboxing para adultos.",
          kind: PlanKind.TRAINING,
          billingCycle: BillingCycle.MONTHLY,
          amountCents: 3500,
          dueDay: 8,
          isPublic: true,
          active: true,
          sortOrder: 1,
        }),
        plans.create({
          name: "Mensalidade Jovem",
          description: "Treinos para jovens / iniciantes.",
          kind: PlanKind.TRAINING,
          billingCycle: BillingCycle.MONTHLY,
          amountCents: 2500,
          dueDay: 8,
          isPublic: true,
          active: true,
          sortOrder: 2,
        }),
        plans.create({
          name: "Quota Sócio Anual",
          description: "Quota anual de sócio da associação (uso interno).",
          kind: PlanKind.MEMBERSHIP,
          billingCycle: BillingCycle.ANNUAL,
          amountCents: 1200,
          dueDay: 8,
          isPublic: false,
          active: true,
          sortOrder: 10,
        }),
      ]);
    }

    console.log("Seed complete. Super Admin:", email);
    console.log(
      "Password: valor de ADMIN_PASSWORD no .env (não commitada). mustChangePassword=true role=SUPER_ADMIN",
    );
  } finally {
    await ds.destroy();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
