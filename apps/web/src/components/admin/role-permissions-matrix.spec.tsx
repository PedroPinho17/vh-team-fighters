import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { can, PERMISSION_GROUPS, roleLabel } from "@vh/shared";
import { RolePermissionsMatrix } from "./role-permissions-matrix";

describe("RolePermissionsMatrix", () => {
  it("renders role headers and a sample area label from the shared matrix", () => {
    const html = renderToStaticMarkup(<RolePermissionsMatrix />);
    expect(html).toContain(roleLabel("ADMIN"));
    expect(html).toContain(roleLabel("EDITOR"));
    expect(html).toContain(PERMISSION_GROUPS[0].label);
    const area = PERMISSION_GROUPS[0].areas[0];
    expect(html).toContain(can("ADMIN", area) ? "Sim" : "Não");
  });
});