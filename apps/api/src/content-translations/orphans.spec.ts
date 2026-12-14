import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundException } from "@nestjs/common";
import { AssociacaoService } from "../associacao/associacao.service";
import { FaqService } from "../faq/faq.service";
import { PlansService } from "../plans/plans.service";

/**
 * Deleting content must also delete its translations (and only after the content itself was
 * removed). posts, events, people, history, modalities and gallery are covered by their own
 * service specs; this one covers faq, plans (hard delete only) and associacao.
 */

const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };

function repo() {
  return {
    findOneBy: vi.fn(),
    save: vi.fn(async (x: unknown) => x),
    remove: vi.fn(),
    count: vi.fn(),
    create: vi.fn((x: unknown) => x),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("FaqService.remove", () => {
  const faq = repo();
  const siteContent = { invalidatePublic: vi.fn() };
  let service: FaqService;

  beforeEach(() => {
    service = new FaqService(faq as never, siteContent as never, translations as never);
  });

  it("drops the translations of the removed question", async () => {
    faq.findOneBy.mockResolvedValue({ id: "f1" });
    faq.remove.mockResolvedValue(undefined);
    await expect(service.remove("f1")).resolves.toEqual({ ok: true });
    expect(translations.deleteForEntity).toHaveBeenCalledWith("faq_item", "f1");
  });

  it("keeps them when the question does not exist or cannot be removed", async () => {
    faq.findOneBy.mockResolvedValue(null);
    await expect(service.remove("x")).rejects.toBeInstanceOf(NotFoundException);
    faq.findOneBy.mockResolvedValue({ id: "f1" });
    faq.remove.mockRejectedValue(new Error("db down"));
    await expect(service.remove("f1")).rejects.toThrow("db down");
    expect(translations.deleteForEntity).not.toHaveBeenCalled();
  });

  it("update queues the stale DeepL refresh", async () => {
    faq.findOneBy.mockResolvedValue({ id: "f1", question: "Q" });
    await service.update("f1", { question: "Q2", answer: "A" } as never);
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("faq_item", "f1");
  });
});

describe("AssociacaoService.remove", () => {
  const posts = repo();
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  let service: AssociacaoService;

  beforeEach(() => {
    service = new AssociacaoService(
      posts as never,
      {} as never,
      redis as never,
      translations as never,
      { announce: vi.fn() } as never,
    );
  });

  it("drops the translations of the removed publication", async () => {
    posts.findOneBy.mockResolvedValue({ id: "a1" });
    posts.remove.mockResolvedValue(undefined);
    await expect(service.remove("a1")).resolves.toEqual({ ok: true });
    expect(translations.deleteForEntity).toHaveBeenCalledWith("association_post", "a1");
  });

  it("keeps them when the removal fails", async () => {
    posts.findOneBy.mockResolvedValue({ id: "a1" });
    posts.remove.mockRejectedValue(new Error("db down"));
    await expect(service.remove("a1")).rejects.toThrow("db down");
    expect(translations.deleteForEntity).not.toHaveBeenCalled();
  });

  it("update queues the stale DeepL refresh", async () => {
    posts.findOneBy.mockResolvedValue({ id: "a1", title: "T" });
    await service.update("a1", { title: "T2" } as never);
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("association_post", "a1");
  });
});

describe("PlansService.remove", () => {
  const plans = repo();
  const charges = repo();
  const members = repo();
  const modules = { isEnabled: vi.fn() };
  let service: PlansService;

  beforeEach(() => {
    modules.isEnabled.mockResolvedValue(true);
    charges.count.mockResolvedValue(0);
    members.count.mockResolvedValue(0);
    service = new PlansService(
      plans as never,
      charges as never,
      members as never,
      modules as never,
      translations as never,
      repo() as never,
      repo() as never,
    );
  });

  it("a hard delete drops the plan's translations", async () => {
    plans.findOneBy.mockResolvedValue({ id: "pl1", kind: "TRAINING" });
    await expect(service.remove("pl1")).resolves.toEqual({ ok: true });
    expect(plans.remove).toHaveBeenCalled();
    expect(translations.deleteForEntity).toHaveBeenCalledWith("plan", "pl1");
  });

  it("a plan that is only deactivated (it has charges) keeps its translations", async () => {
    plans.findOneBy.mockResolvedValue({ id: "pl1", kind: "TRAINING", active: true, isPublic: true });
    charges.count.mockResolvedValue(2);
    await service.remove("pl1");
    expect(plans.remove).not.toHaveBeenCalled();
    expect(translations.deleteForEntity).not.toHaveBeenCalled();
  });

  it("patch queues the stale DeepL refresh", async () => {
    plans.findOneBy.mockResolvedValue({ id: "pl1", kind: "TRAINING", name: "Mensal" });
    await service.patch("pl1", { name: "Mensal 2" } as never);
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("plan", "pl1");
  });
});
