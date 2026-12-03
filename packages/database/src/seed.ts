process.env.TZ = "UTC";

import "reflect-metadata";
import { config as loadEnv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { hashPassword } from "better-auth/crypto";
import { CREDENTIAL_PROVIDER_ID, credentialAccountFields } from "./credential-account";
import { AppDataSource } from "./data-source";
import { Account } from "./entities/account.entity";
import { ContactSettings } from "./entities/contact-settings.entity";
import { Event } from "./entities/event.entity";
import { ModuleFlag } from "./entities/module-flag.entity";
import { Person } from "./entities/person.entity";
import { Post } from "./entities/post.entity";
import { SiteHome } from "./entities/site-home.entity";
import { TrainingSlot } from "./entities/training-slot.entity";
import { User } from "./entities/user.entity";
import {
  MODULE_FLAG_DEFAULTS,
  MODULE_FLAG_KEYS,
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
