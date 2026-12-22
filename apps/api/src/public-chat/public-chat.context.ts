import { Inject, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import {
  AssociationPost,
  ContactSettings,
  FaqItem,
  Modality,
  PageContent,
  Plan,
  PriceGroup,
  Person,
  PersonRole,
  PlanKind,
  SiteSettings,
  Sponsor,
  TrainingSlot,
} from "@vh/database";
import { publicChatContextCacheKey } from "../common/cache-keys";
import { ModulesService } from "../modules/modules.service";
import { RedisService } from "../redis/redis.service";
import { priceGroupsAsPublicList } from "../plans/plans.service";
import {
  attachPlansToModalities,
  buildPlanEntry,
  buildScheduleEntries,
  truncate,
} from "./public-chat.format";
import { getBrandConfig } from "@vh/shared";

const CACHE_TTL_SEC = 60;

const PAGE_KEYS = ["sobre", "contactos", "associacao", "patrocinadores"] as const;



export type PublicChatContext = {
  club: Record<string, unknown>;
  contact: Record<string, unknown> | null;
  pages: Array<Record<string, unknown>>;
  modalities: Array<Record<string, unknown>>;
  schedule: Array<Record<string, unknown>>;
  plans: Array<Record<string, unknown>>;
  faq: Array<Record<string, unknown>>;
  associationPosts: Array<Record<string, unknown>>;
  sponsors: Array<Record<string, unknown>>;
};

/**
 * Builds a compact public-only grounded context. Uses TypeORM repositories directly —
 * never imports Members/Charges/Payments/Enrollments/Audit/AdminAssistant modules.
 */
@Injectable()
export class PublicChatContextService {
  constructor(
    @InjectRepository(SiteSettings) private readonly settings: Repository<SiteSettings>,
    @InjectRepository(ContactSettings) private readonly contacts: Repository<ContactSettings>,
    @InjectRepository(PageContent) private readonly pages: Repository<PageContent>,
    @InjectRepository(Modality) private readonly modalities: Repository<Modality>,
    @InjectRepository(TrainingSlot) private readonly slots: Repository<TrainingSlot>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(FaqItem) private readonly faq: Repository<FaqItem>,
    @InjectRepository(AssociationPost) private readonly associationPosts: Repository<AssociationPost>,
    @InjectRepository(Sponsor) private readonly sponsors: Repository<Sponsor>,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  async getContext(): Promise<PublicChatContext> {
    const [associationOn, sponsorsOn, faqOn, paymentsOn] = await Promise.all([
      this.modules.isEnabled("association"),
      this.modules.isEnabled("sponsors"),
      this.modules.isEnabled("faq"),
      this.modules.isEnabled("payments"),
    ]);
    const cacheKey = publicChatContextCacheKey({
      association: associationOn,
      sponsors: sponsorsOn,
      faq: faqOn,
      payments: paymentsOn,
    });

    try {
      const cached = await this.redis.getJson<PublicChatContext>(cacheKey);
      if (cached) return cached;
    } catch {
      // fall through to DB
    }

    const settings = await this.settings.find({ order: { createdAt: "ASC" }, take: 1 });
    const clubRow = settings[0] ?? null;
    const club: Record<string, unknown> = {
      clubName: clubRow?.clubName ?? getBrandConfig().clubName,
      footerSlogan: clubRow?.footerSlogan ?? null,
    };
    if (associationOn && clubRow) {
      club.associationHours = clubRow.associationHours;
      club.associationAddress = clubRow.associationAddress;
      club.associationInstagram = clubRow.associationInstagram;
      // Public WhatsApp for association is OK (it's on the public site).
      club.associationWhatsapp = clubRow.associationWhatsapp;
    }

    const contactRows = await this.contacts.find({ order: { createdAt: "ASC" }, take: 1 });
    const c = contactRows[0];
    const contact = c
      ? {
          address: c.address,
          phone: c.phone,
          email: c.email,
          openingHours: c.openingHours,
          instagramUrl: c.instagramUrl,
          facebookUrl: c.facebookUrl,
          youtubeUrl: c.youtubeUrl,
        }
      : null;

    const pageKeys = PAGE_KEYS.filter((key) => {
      if (key === "associacao") return associationOn;
      if (key === "patrocinadores") return sponsorsOn;
      return true;
    });
    const pageRows = pageKeys.length
      ? await this.pages
          .createQueryBuilder("p")
          .select(["p.key", "p.title", "p.intro", "p.bodyMarkdown"])
          .where("p.key IN (:...keys)", { keys: pageKeys })
          .getMany()
      : [];
    const pages = pageRows.map((p) => ({
      key: p.key,
      title: p.title,
      intro: p.intro,
      // Truncate long markdown for the LLM context budget.
      body: truncate(p.bodyMarkdown ?? "", 800),
    }));

    const modalityRows = await this.modalities.find({
      where: { published: true },
      order: { order: "ASC" },
      select: ["id", "name", "shortDescription", "description"],
    });
    let modalities: Array<Record<string, unknown>> = modalityRows.map((m) => ({
      name: m.name,
      description: m.shortDescription || truncate(m.description ?? "", 300),
    }));

    // Class label + joined catalogue modalities, so the model can name the exact class.
    const slotRows = await this.slots.find({
      where: { published: true },
      relations: { slotModalities: { modality: true } },
      order: { day: "ASC", sortOrder: "ASC" },
    });
    let plans: Array<Record<string, unknown>> = [];
    // Same price list as the site: training plans only with the «plans» module on, otherwise
    // the price groups. (Any module toggle clears every cached context, so no extra key.)
    const plansOn = paymentsOn && (await this.modules.isEnabled("plans"));
    if (paymentsOn && !plansOn) {
      const [groups, mods] = await Promise.all([
        this.modalities.manager.getRepository(PriceGroup).find({ where: { active: true } }),
        this.modalities.find({ select: ["name", "priceGroupId", "published", "order"] }),
      ]);
      plans = priceGroupsAsPublicList(groups, mods).map((p) =>
        buildPlanEntry(
          p,
          mods
            .filter((m) => m.priceGroupId === p.id && m.published !== false)
            .sort((x, y) => x.order - y.order || x.name.localeCompare(y.name, "pt"))
            .map((m) => m.name),
        ),
      );
    }
    if (plansOn) {
      const planRows = await this.plans.find({
        where: { active: true, isPublic: true, kind: PlanKind.TRAINING },
        order: { sortOrder: "ASC" },
        select: ["name", "description", "billingCycle", "amountCents"],
      });
      plans = planRows.map((p) => buildPlanEntry(p));
    }

    // Public coaches only (published with consent), by modality, for modalities and schedule.
    const coachesByModalityId = new Map<string, string[]>();
    const coachRows = await this.modalities.manager.getRepository(Person).find({
      where: { role: PersonRole.COACH, published: true, publicationConsent: true },
      relations: { personModalities: true },
      order: { sortOrder: "ASC", name: "ASC" },
      select: { id: true, name: true, modalityId: true, personModalities: { id: true, modalityId: true } },
    });
    for (const person of coachRows ?? []) {
      const ids = new Set<string>(
        [person.modalityId, ...(person.personModalities ?? []).map((pm) => pm.modalityId)].filter(
          (id): id is string => Boolean(id),
        ),
      );
      for (const id of ids) {
        coachesByModalityId.set(id, [...(coachesByModalityId.get(id) ?? []), person.name]);
      }
    }
    const schedule = buildScheduleEntries(slotRows, coachesByModalityId);
    modalities = attachPlansToModalities(
      modalities.map((m, i) => {
        const coaches = coachesByModalityId.get(modalityRows[i]?.id ?? "") ?? [];
        return coaches.length ? { ...m, coaches } : m;
      }),
      plans,
    );

    let faq: Array<Record<string, unknown>> = [];
    if (faqOn) {
      const faqRows = await this.faq.find({
        where: { published: true },
        order: { order: "ASC" },
        select: ["question", "answer", "category"],
        take: 30,
      });
      faq = faqRows.map((f) => ({
        question: f.question,
        answer: truncate(f.answer, 400),
        category: f.category,
      }));
    }

    let associationPosts: Array<Record<string, unknown>> = [];
    if (associationOn) {
      const posts = await this.associationPosts.find({
        where: { published: true },
        order: { order: "ASC", createdAt: "DESC" },
        select: ["title", "category", "eventDate", "description"],
        take: 10,
      });
      associationPosts = posts.map((p) => ({
        title: p.title,
        category: p.category,
        eventDate: p.eventDate ? p.eventDate.toISOString().slice(0, 10) : null,
        description: truncate(p.description ?? "", 300),
      }));
    }

    let sponsors: Array<Record<string, unknown>> = [];
    if (sponsorsOn) {
      // Explicit select — NEVER amountCents / counterpartNotes / startsAt / endsAt.
      const sponsorRows = await this.sponsors.find({
        where: { active: true },
        order: { order: "ASC" },
        select: ["name", "tier", "websiteUrl"],
      });
      sponsors = sponsorRows.map((s) => ({
        name: s.name,
        tier: s.tier,
        websiteUrl: s.websiteUrl,
      }));
    }

    const context: PublicChatContext = {
      club,
      contact,
      pages,
      modalities,
      schedule,
      plans,
      faq,
      associationPosts,
      sponsors,
    };

    try {
      await this.redis.setJson(cacheKey, context, CACHE_TTL_SEC);
    } catch {
      // ignore cache write failures
    }
    return context;
  }
}
