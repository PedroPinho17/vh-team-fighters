import { describe, expect, it, vi } from "vitest";
import { addReplacingTerminalJob } from "./queue-job";

describe("addReplacingTerminalJob", () => {
  it("removes a failed job before re-queueing the same jobId", async () => {
    const remove = vi.fn().mockResolvedValue(undefined);
    const existing = {
      getState: vi.fn().mockResolvedValue("failed"),
      remove,
    };
    const queue = {
      getJob: vi.fn().mockResolvedValue(existing),
      add: vi.fn().mockResolvedValue({ id: "new" }),
    };

    await addReplacingTerminalJob(queue, "refresh", { entityId: "p1" }, { jobId: "post-p1" });

    expect(existing.getState).toHaveBeenCalled();
    expect(remove).toHaveBeenCalled();
    expect(queue.add).toHaveBeenCalledWith(
      "refresh",
      { entityId: "p1" },
      expect.objectContaining({ jobId: "post-p1" }),
    );
  });

  it("removes a completed job before re-queueing", async () => {
    const remove = vi.fn().mockResolvedValue(undefined);
    const queue = {
      getJob: vi.fn().mockResolvedValue({
        getState: vi.fn().mockResolvedValue("completed"),
        remove,
      }),
      add: vi.fn().mockResolvedValue({}),
    };
    await addReplacingTerminalJob(queue, "overdue", { chargeId: "c1" }, { jobId: "OVERDUE-c1" });
    expect(remove).toHaveBeenCalled();
  });

  it("leaves active/waiting jobs alone and still calls add", async () => {
    const remove = vi.fn();
    const queue = {
      getJob: vi.fn().mockResolvedValue({
        getState: vi.fn().mockResolvedValue("active"),
        remove,
      }),
      add: vi.fn().mockResolvedValue({}),
    };
    await addReplacingTerminalJob(queue, "refresh", {}, { jobId: "x" });
    expect(remove).not.toHaveBeenCalled();
    expect(queue.add).toHaveBeenCalled();
  });

  it("adds normally when no prior job exists", async () => {
    const queue = {
      getJob: vi.fn().mockResolvedValue(null),
      add: vi.fn().mockResolvedValue({}),
    };
    await addReplacingTerminalJob(queue, "refresh", {}, { jobId: "x" });
    expect(queue.add).toHaveBeenCalled();
  });
});
