import { describe, expect, it, vi } from "vitest";
import { superuserConnectionWarning } from "./connection-role";

describe("superuserConnectionWarning", () => {
  it("warns only for a superuser connection, naming the role", async () => {
    const su = { query: vi.fn().mockResolvedValue([{ who: "vh", rolsuper: true }]) };
    expect(await superuserConnectionWarning(su)).toMatch(/papel vh, que é superutilizador.*APP_DB_USER/);
    expect(su.query).toHaveBeenCalledWith(expect.stringContaining("rolname = current_user"));
    const app = { query: vi.fn().mockResolvedValue([{ who: "vh_app", rolsuper: false }]) };
    expect(await superuserConnectionWarning(app)).toBeNull();
  });

  it("stays quiet when the check itself fails or returns nothing", async () => {
    expect(await superuserConnectionWarning({ query: vi.fn().mockRejectedValue(new Error("x")) })).toBeNull();
    expect(await superuserConnectionWarning({ query: vi.fn().mockResolvedValue([]) })).toBeNull();
  });
});
