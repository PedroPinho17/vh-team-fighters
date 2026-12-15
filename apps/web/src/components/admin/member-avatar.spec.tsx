/** @vitest-environment jsdom */

import { readFeatureSource } from "@/test-support/feature-source";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MemberAvatar, memberInitials } from "./member-avatar";

afterEach(cleanup);

describe("memberInitials", () => {
  it("uses the first and last name", () => {
    expect(memberInitials("Ana Maria Silva")).toBe("AS");
    expect(memberInitials("ricardo")).toBe("R");
    expect(memberInitials("  Érica   Conceição ")).toBe("ÉC");
    expect(memberInitials("")).toBe("?");
  });
});

describe("MemberAvatar", () => {
  it("shows the photo as a 40px lazy thumbnail with a descriptive alt", () => {
    render(<MemberAvatar fullName="Ana Silva" photoKey="https://media.example/members/a.jpg" />);
    const img = screen.getByRole("img", { name: "Fotografia de Ana Silva" });
    expect(img.getAttribute("src")).toBe("https://media.example/members/a.jpg");
    expect(img.getAttribute("loading")).toBe("lazy");
    // Fixed box: no layout shift while loading.
    expect(img.getAttribute("width")).toBe("40");
    expect(img.getAttribute("height")).toBe("40");
    expect(img.className).toContain("h-10 w-10");
    expect(img.className).toContain("rounded-md");
    expect(img.className).toContain("object-cover");
    expect(img.className).toContain("object-top");
  });

  it("is 96px on the athlete detail", () => {
    render(<MemberAvatar fullName="Ana Silva" photoKey="https://media.example/a.jpg" size={96} />);
    const img = screen.getByRole("img", { name: "Fotografia de Ana Silva" });
    expect(img.getAttribute("width")).toBe("96");
    expect(img.className).toContain("h-24 w-24");
  });

  it("falls back to initials without a photo", () => {
    const { container } = render(<MemberAvatar fullName="Bruno Costa" photoKey={null} />);
    expect(screen.queryByRole("img")).toBeNull();
    const fallback = container.querySelector("[data-avatar-fallback]");
    expect(fallback?.textContent).toBe("BC");
    expect(fallback?.getAttribute("aria-hidden")).toBe("true");
    expect(fallback?.className).toContain("h-10 w-10");
  });

  it("falls back to initials when the photo fails to load", () => {
    const { container } = render(<MemberAvatar fullName="Carla Dias" photoKey="https://media.example/x.jpg" />);
    fireEvent.error(screen.getByRole("img"));
    expect(screen.queryByRole("img")).toBeNull();
    expect(container.querySelector("[data-avatar-fallback]")?.textContent).toBe("CD");
  });

  it("is used in the Atletas name column and the detail", () => {
    const grid = readFeatureSource(join(__dirname, "members-grid.tsx"));
    expect(grid).toContain("<MemberAvatar fullName={m.fullName} photoKey={m.photoKey} />");
    expect(grid).toContain("<MemberAvatar fullName={detail.fullName} photoKey={detail.photoKey} size={96} />");
  });
});
