/** @vitest-environment jsdom */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PeopleCareerGate } from "./people-career-gate";

describe("PeopleCareerGate", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows career sections when role is COACH", () => {
    render(
      <PeopleCareerGate role="COACH">
        <p>Dados de carreira</p>
      </PeopleCareerGate>,
    );
    expect(screen.getByTestId("people-career-sections")).toBeTruthy();
    expect(screen.getByText("Dados de carreira")).toBeTruthy();
  });

  it("hides career sections when role is FIGHTER", () => {
    render(
      <PeopleCareerGate role="FIGHTER">
        <p>Dados de carreira</p>
      </PeopleCareerGate>,
    );
    expect(screen.queryByTestId("people-career-sections")).toBeNull();
    expect(screen.queryByText("Dados de carreira")).toBeNull();
  });
});
