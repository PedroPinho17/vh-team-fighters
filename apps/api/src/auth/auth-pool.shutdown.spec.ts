import { describe, expect, it, vi } from "vitest";

const { closeAuthPool } = vi.hoisted(() => ({
  closeAuthPool: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("./auth", () => ({ closeAuthPool }));

import { AuthPoolShutdown } from "./auth-pool.shutdown";

describe("AuthPoolShutdown", () => {
  it("closes the Better Auth pool on application shutdown", async () => {
    await new AuthPoolShutdown().onApplicationShutdown();
    expect(closeAuthPool).toHaveBeenCalledTimes(1);
  });
});
