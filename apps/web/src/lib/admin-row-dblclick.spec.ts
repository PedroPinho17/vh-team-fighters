/** @vitest-environment jsdom */

import { describe, expect, it } from "vitest";
import { shouldHandleRowDoubleClick } from "./admin-row-dblclick";

function eventFrom(rowHtml: string, targetSelector: string) {
  const table = document.createElement("table");
  table.innerHTML = `<tbody>${rowHtml}</tbody>`;
  const currentTarget = table.querySelector("tr")!;
  const target = currentTarget.querySelector(targetSelector) ?? currentTarget;
  return { target, currentTarget };
}

describe("shouldHandleRowDoubleClick", () => {
  it("allows double-click on plain row text", () => {
    const ev = eventFrom(
      `<tr><td class="name">Ana Costa</td><td><button type="button">Editar</button></td></tr>`,
      "td.name",
    );
    expect(shouldHandleRowDoubleClick(ev)).toBe(true);
  });

  it("ignores double-click on buttons and links inside the row", () => {
    const withButton = eventFrom(
      `<tr><td>Ana</td><td><button type="button">Editar</button></td></tr>`,
      "button",
    );
    expect(shouldHandleRowDoubleClick(withButton)).toBe(false);

    const withLink = eventFrom(`<tr><td><a href="/x">Ver</a></td></tr>`, "a");
    expect(shouldHandleRowDoubleClick(withLink)).toBe(false);

    const marked = eventFrom(
      `<tr><td><span data-no-row-dblclick>x</span></td></tr>`,
      "[data-no-row-dblclick]",
    );
    expect(shouldHandleRowDoubleClick(marked)).toBe(false);
  });
});
