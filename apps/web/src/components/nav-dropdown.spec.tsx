import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NavDropdown, NavDropdownList } from "./nav-dropdown";

const items = [
  { href: "/noticias", labelKey: "/noticias" },
  { href: "/eventos", labelKey: "/eventos" },
  { href: "/galeria", labelKey: "/galeria" },
];

const labelFor = (l: { labelKey: string }) => l.labelKey.slice(1).toUpperCase();

describe("NavDropdown markup (closed)", () => {
  const html = renderToStaticMarkup(
    <NavDropdown
      id="novidades"
      label="Novidades"
      items={items}
      pathname="/"
      labelFor={labelFor}
      submenuLabel="Submenu"
      active={false}
    />,
  );

  it("is a disclosure button: aria-expanded, no menu semantics", () => {
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("aria-haspopup");
    expect(html).not.toContain("role=");
  });

  it("only references the list while it is open", () => {
    expect(html).not.toContain("aria-controls");
    expect(html).not.toContain("<ul");
  });
});

describe("NavDropdownList markup (open)", () => {
  const html = renderToStaticMarkup(
    <NavDropdownList
      id="list-1"
      items={items}
      pathname="/eventos/3"
      labelFor={labelFor}
      submenuLabel="Submenu"
    />,
  );

  it("renders plain links that stay in the Tab order", () => {
    expect(html.match(/<a /g)).toHaveLength(3);
    expect(html).not.toContain("tabindex");
    expect(html).not.toContain("tabIndex");
    expect(html).not.toContain('role="menu');
    expect(html).not.toContain('role="none"');
    expect(html).toContain('id="list-1"');
    expect(html).toContain('aria-label="Submenu"');
  });

  it("uses the redesign panel: 12px radius, strong border, 8px padding, 44px items", () => {
    expect(html).toContain("rounded-xl");
    expect(html).toContain("border-line-strong");
    expect(html).toContain("p-2");
    expect(html).toContain("min-h-11");
    expect(html).toContain("rounded-lg");
    expect(html).toContain("hover:bg-panel-2");
  });

  it("marks only the current section", () => {
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    const eventos = html.split("<li>").find((li) => li.includes('href="/eventos"')) ?? "";
    expect(eventos).toContain('aria-current="page"');
  });
});

describe("NavDropdown source contract", () => {
  const source = readFileSync(path.join(__dirname, "nav-dropdown.tsx"), "utf8");

  it("does not use ARIA menu roles or roving tabindex", () => {
    expect(source).not.toContain('role="menu');
    expect(source).not.toContain("aria-haspopup");
    expect(source).not.toContain("tabIndex={-1}");
  });

  it("only hovers for mouse pointers and links aria-controls to the open state", () => {
    expect(source).toContain("onPointerEnter");
    expect(source).toContain("onPointerLeave");
    expect(source).toContain("isHoverPointer(e.pointerType)");
    expect(source).toContain("aria-controls={open ? listId : undefined}");
  });

  it("highlights the open trigger with panel background (no Phase 2 descriptions)", () => {
    expect(source).toContain('open && "bg-panel text-cream"');
    expect(source).not.toContain("description");
    expect(source).not.toContain("badge");
  });
});
