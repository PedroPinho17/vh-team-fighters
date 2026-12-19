import { describe, expect, it } from "vitest";
import { REGISTRATION_FILTERS } from "../registrations/registration-status";
import { EDITOR_TOOL_NAMES, FINANCIAL_TOOL_NAMES, buildAssistantTools } from "./assistant-tool-defs";

const ALL = { payments: true, membership: true, enrollments: true, sponsors: true };

type Schema = { properties: Record<string, { enum?: string[]; description?: string }>; required?: string[] };

function toolsByName(role = "SUPER_ADMIN") {
  return new Map(buildAssistantTools(ALL, role).map((t) => [t.function.name, t.function]));
}

describe("assistant tool definitions (sent on every round: short, nothing removed)", () => {
  it("offers the 17 admin tools, every parameter and every value", () => {
    const tools = toolsByName();
    expect([...tools.keys()].sort()).toEqual(
      [...FINANCIAL_TOOL_NAMES, ...EDITOR_TOOL_NAMES.filter((n) => n !== "listPublicSponsors")].sort(),
    );
    expect(tools.size).toBe(17);

    const params = (name: string) => tools.get(name)!.parameters as Schema;
    expect(Object.keys(params("getPaymentSummary").properties)).toEqual(["period", "kind"]);
    expect(params("getPaymentSummary").properties.kind!.enum).toEqual(["TRAINING", "MEMBERSHIP"]);
    expect(Object.keys(params("listUnpaidMembers").properties)).toEqual(["period", "kind"]);
    expect(Object.keys(params("listOverdueMembers").properties)).toEqual(["kind"]);
    expect(params("getMemberStatus").required).toEqual(["name"]);
    expect(params("getRevenueByMonth").required).toEqual(["from", "to"]);
    expect(Object.keys(params("listRecentEnrollments").properties)).toEqual(["limit"]);
    expect(params("listAthletesByPaymentStatus").properties.paymentStatus!.enum).toEqual(["all", "paid", "unpaid"]);
    expect(Object.keys(params("listRecentNotifications").properties)).toEqual(["limit"]);
    expect(params("listAthletesByRegistrationStatus").properties.status!.enum).toEqual([...REGISTRATION_FILTERS]);
  });

  it("every enum value keeps its meaning in the description", () => {
    const tools = toolsByName();
    const status = (tools.get("listAthletesByRegistrationStatus")!.parameters as Schema).properties.status!;
    for (const value of REGISTRATION_FILTERS) expect(status.description).toContain(`${value} = `);
    expect(status.description).toContain("(por omissão)");
    const payment = (tools.get("listAthletesByPaymentStatus")!.parameters as Schema).properties.paymentStatus!;
    for (const value of ["all", "paid", "unpaid"]) expect(payment.description).toContain(`${value} = `);
    const kind = (tools.get("getPaymentSummary")!.parameters as Schema).properties.kind!;
    expect(kind.description).toMatch(/TRAINING = .*MEMBERSHIP = /);
  });

  it("read-only tools still say so, and the whole list fits a small budget", () => {
    const tools = toolsByName();
    expect(tools.get("listRecentNotifications")!.description).toContain("Só leitura");
    expect(tools.get("listEmailTemplates")!.description).toContain("Só leitura");
    expect(tools.get("listAthletesByPaymentStatus")!.description).toContain("sem dados pessoais");
    // Was 6 619 characters before the descriptions were shortened.
    expect(JSON.stringify(buildAssistantTools(ALL, "SUPER_ADMIN")).length).toBeLessThan(6_000);
  });

  it("an editor still gets only the 4 content tools", () => {
    expect([...toolsByName("EDITOR").keys()]).toEqual([...EDITOR_TOOL_NAMES]);
  });
});
