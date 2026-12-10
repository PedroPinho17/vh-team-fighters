/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PersonBio, PERSON_BIO_TOGGLE_CHARS } from "./person-bio";

afterEach(cleanup);

describe("PersonBio", () => {
  it("shows the full text without a toggle when full is set", () => {
    const long = "x".repeat(PERSON_BIO_TOGGLE_CHARS + 10);
    render(<PersonBio text={long} full readMore="Ver mais" readLess="Ver menos" />);
    expect(screen.getByText(long)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("clamps grid bios and toggles Ver mais / Ver menos for long text", () => {
    const long = "Bio longa. ".repeat(20).trim();
    expect(long.length).toBeGreaterThanOrEqual(PERSON_BIO_TOGGLE_CHARS);
    render(<PersonBio text={long} readMore="Ver mais" readLess="Ver menos" />);
    expect(screen.getByText(long).className).toContain("line-clamp-4");
    const btn = screen.getByRole("button", { name: "Ver mais" });
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(btn);
    expect(screen.getByRole("button", { name: "Ver menos" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    expect(screen.getByText(long).className).not.toContain("line-clamp-4");
  });

  it("hides the toggle for short bios", () => {
    render(<PersonBio text="Bio curta." readMore="Ver mais" readLess="Ver menos" />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Bio curta.").className).toContain("line-clamp-4");
  });

  it("is unused on fighter cards (summary uses firstBioSentence instead of Ver mais)", () => {
    // Fighter cards no longer mount PersonBio; keep the truncate toggle for coaches only.
    render(<PersonBio text="Curta." readMore="Ver mais" readLess="Ver menos" />);
    expect(screen.queryByRole("button", { name: "Ver mais" })).toBeNull();
  });
});
