import { beforeEach, describe, expect, it, vi } from "vitest";
import { EventsController, parsePublicEventsQuery } from "./events.controller";

describe("EventsController", () => {
  const eventsService = {
    listPublic: vi.fn(),
    getPublic: vi.fn(),
    listAdmin: vi.fn(),
    getAdmin: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  };
  let controller: EventsController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new EventsController(eventsService as never);
  });

  it("delegates public and admin routes", async () => {
    await controller.listPublic();
    await controller.getPublic("ev1");
    await controller.listAdmin();
    await controller.getAdmin("ev1");
    await controller.create({ title: "T" } as never);
    await controller.update("ev1", { title: "U" } as never);
    await controller.remove("ev1");
    expect(eventsService.listPublic).toHaveBeenCalledWith({});
    expect(eventsService.getPublic).toHaveBeenCalledWith("ev1");
    expect(eventsService.getAdmin).toHaveBeenCalledWith("ev1");
    expect(eventsService.remove).toHaveBeenCalledWith("ev1");
  });

  it("passes upcoming/limit to the service", async () => {
    await controller.listPublic("1", "4");
    expect(eventsService.listPublic).toHaveBeenCalledWith({ upcoming: true, limit: 4 });
  });
});

describe("parsePublicEventsQuery", () => {
  it("accepts upcoming=1|true and limit 1..12; ignores anything else", () => {
    expect(parsePublicEventsQuery()).toEqual({});
    expect(parsePublicEventsQuery("true", "12")).toEqual({ upcoming: true, limit: 12 });
    expect(parsePublicEventsQuery("0", "0")).toEqual({});
    expect(parsePublicEventsQuery("yes", "13")).toEqual({});
    expect(parsePublicEventsQuery(undefined, "-1")).toEqual({});
    expect(parsePublicEventsQuery(undefined, "3.5")).toEqual({});
  });
});
