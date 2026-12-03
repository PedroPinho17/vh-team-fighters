import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { FaqItem } from "@vh/database";
import { stripUndefined } from "../common/strip-undefined";
import { SiteContentService } from "../site-content/site-content.service";
import { UpsertFaqDto } from "./faq.dto";

@Injectable()
export class FaqService {
  constructor(
    @InjectRepository(FaqItem)
    private readonly faq: Repository<FaqItem>,
    @Inject(SiteContentService) private readonly siteContent: SiteContentService,
  ) {}

  listAdmin() {
    return this.faq.find({ order: { order: "ASC", question: "ASC" } });
  }

  async create(dto: UpsertFaqDto) {
    const saved = await this.faq.save(this.faq.create(dto));
    await this.siteContent.invalidatePublic();
    return saved;
  }

  async update(id: string, dto: UpsertFaqDto) {
    const existing = await this.faq.findOneBy({ id });
    if (!existing) throw new NotFoundException("Pergunta não encontrada");
    const saved = await this.faq.save(Object.assign(existing, stripUndefined(dto)));
    await this.siteContent.invalidatePublic();
    return saved;
  }

  async remove(id: string) {
    const existing = await this.faq.findOneBy({ id });
    if (!existing) throw new NotFoundException("Pergunta não encontrada");
    await this.faq.remove(existing);
    await this.siteContent.invalidatePublic();
    return { ok: true };
  }
}
