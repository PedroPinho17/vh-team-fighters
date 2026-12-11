import { beforeEach, describe, expect, it, vi } from "vitest";
import { PeopleController } from "./people.controller";

describe("PeopleController", () => {
  const peopleService = {
    listPublic: vi.fn(),
    listAdmin: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    setHomeFeatured: vi.fn(),
    remove: vi.fn(),
    listMilestones: vi.fn(),
    createMilestone: vi.fn(),
    updateMilestone: vi.fn(),
    removeMilestone: vi.fn(),
    reorderMilestones: vi.fn(),
    createCredential: vi.fn(),
    updateCredential: vi.fn(),
    removeCredential: vi.fn(),
    reorderCredentials: vi.fn(),
    confirmCv: vi.fn(),
    removeCv: vi.fn(),
    getPublicCv: vi.fn(),
  };
  let controller: PeopleController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new PeopleController(peopleService as never);
  });

  it("delegates listPublic with role and optional modality slug", async () => {
    peopleService.listPublic.mockResolvedValue([]);
    await controller.listPublic("FIGHTER" as never);
    expect(peopleService.listPublic).toHaveBeenCalledWith("FIGHTER", undefined);
    await controller.listPublic("COACH" as never, "boxe");
    expect(peopleService.listPublic).toHaveBeenCalledWith("COACH", "boxe");
  });

  it("delegates admin CRUD", async () => {
    await controller.listAdmin();
    await controller.get("p1");
    await controller.create({ name: "A" } as never);
    await controller.update("p1", { name: "B" } as never);
    await controller.remove("p1");
    expect(peopleService.listAdmin).toHaveBeenCalled();
    expect(peopleService.get).toHaveBeenCalledWith("p1");
    expect(peopleService.create).toHaveBeenCalled();
    expect(peopleService.update).toHaveBeenCalledWith("p1", { name: "B" });
    expect(peopleService.remove).toHaveBeenCalledWith("p1");
  });

  it("delegates the homepage toggle", async () => {
    await controller.setHomeFeatured("p1", { featuredOnHome: true });
    expect(peopleService.setHomeFeatured).toHaveBeenCalledWith("p1", { featuredOnHome: true });
  });

  it("delegates career milestone and credential routes", async () => {
    await controller.listMilestones("p1");
    await controller.createMilestone("p1", { year: 2020, title: "Marco" } as never);
    await controller.updateMilestone("p1", "m1", { year: 2021, title: "Novo" } as never);
    await controller.removeMilestone("p1", "m1");
    await controller.reorderMilestones("p1", { items: [{ id: "m1", sortOrder: 1 }] });
    await controller.createCredential("p1", { title: "CINT" } as never);
    await controller.updateCredential("p1", "c1", { title: "CINT II" } as never);
    await controller.removeCredential("p1", "c1");
    await controller.reorderCredentials("p1", { items: [{ id: "c1", sortOrder: 0 }] });
    await controller.confirmCv("p1", { key: "cvs/x.pdf" });
    await controller.removeCv("p1");
    expect(peopleService.listMilestones).toHaveBeenCalledWith("p1");
    expect(peopleService.createMilestone).toHaveBeenCalledWith("p1", {
      year: 2020,
      title: "Marco",
    });
    expect(peopleService.updateMilestone).toHaveBeenCalledWith("p1", "m1", {
      year: 2021,
      title: "Novo",
    });
    expect(peopleService.removeMilestone).toHaveBeenCalledWith("p1", "m1");
    expect(peopleService.reorderMilestones).toHaveBeenCalled();
    expect(peopleService.createCredential).toHaveBeenCalledWith("p1", { title: "CINT" });
    expect(peopleService.updateCredential).toHaveBeenCalledWith("p1", "c1", {
      title: "CINT II",
    });
    expect(peopleService.removeCredential).toHaveBeenCalledWith("p1", "c1");
    expect(peopleService.reorderCredentials).toHaveBeenCalled();
    expect(peopleService.confirmCv).toHaveBeenCalledWith("p1", { key: "cvs/x.pdf" });
    expect(peopleService.removeCv).toHaveBeenCalledWith("p1");
  });

  it("downloadPublicCv sets PDF headers and streams the file", async () => {
    peopleService.getPublicCv.mockResolvedValue({
      buffer: Buffer.from("%PDF-1.4"),
      filename: "Ana-cv.pdf",
    });
    const res = { setHeader: vi.fn() };
    const file = await controller.downloadPublicCv("p1", res as never);
    expect(peopleService.getPublicCv).toHaveBeenCalledWith("p1");
    expect(res.setHeader).toHaveBeenCalledWith("Content-Type", "application/pdf");
    expect(res.setHeader).toHaveBeenCalledWith(
      "Content-Disposition",
      'attachment; filename="Ana-cv.pdf"',
    );
    expect(res.setHeader).toHaveBeenCalledWith("X-Content-Type-Options", "nosniff");
    expect(file).toBeTruthy();
  });
});
