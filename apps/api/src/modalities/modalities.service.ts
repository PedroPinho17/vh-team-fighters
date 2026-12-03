import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Modality } from "@vh/database";
import { stripUndefined } from "../common/strip-undefined";
import { isUniqueViolation } from "../common/db-errors";
import { SiteContentService } from "../site-content/site-content.service";
import { UpsertModalityDto } from "./modalities.dto";

@Injectable()
export class ModalitiesService {
  constructor(
    @InjectRepository(Modality)
    private readonly modalities: Repository<Modality>,
    @Inject(SiteContentService) private readonly siteContent: SiteContentService,
  ) {}

  listAdmin() {
    return this.modalities.find({ order: { order: "ASC", name: "ASC" } });
  }

  async create(dto: UpsertModalityDto) {
    try {
      const saved = await this.modalities.save(this.modalities.create(dto));
      await this.siteContent.invalidatePublic();
      return saved;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException("Já existe uma modalidade com este slug.");
      }
      throw error;
    }
  }

  async update(id: string, dto: UpsertModalityDto) {
    const existing = await this.modalities.findOneBy({ id });
    if (!existing) throw new NotFoundException("Modalidade não encontrada");
    try {
      const saved = await this.modalities.save(
        Object.assign(existing, stripUndefined(dto)),
      );
      await this.siteContent.invalidatePublic();
      return saved;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException("Já existe uma modalidade com este slug.");
      }
      throw error;
    }
  }

  async remove(id: string) {
    const existing = await this.modalities.findOneBy({ id });
    if (!existing) throw new NotFoundException("Modalidade não encontrada");
    await this.modalities.remove(existing);
    await this.siteContent.invalidatePublic();
    return { ok: true };
  }
}
