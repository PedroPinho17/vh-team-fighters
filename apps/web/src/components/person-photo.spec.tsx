/** @vitest-environment jsdom */

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PersonPhoto } from "./person-photo";

vi.mock("next/image", () => ({
  default: (props: { alt: string; className?: string; src: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={props.alt} className={props.className} src={props.src} data-testid="person-photo-img" />
  ),
}));

afterEach(cleanup);

describe("PersonPhoto", () => {
  it("uses a 4:5 frame with object-cover object-top and the person name as alt", () => {
    const { container } = render(
      <PersonPhoto src="https://cdn.example/people/a.webp" alt="Ana Silva" sizes="33vw" />,
    );
    const frame = container.firstElementChild as HTMLElement;
    expect(frame.className).toContain("aspect-[4/5]");
    const img = container.querySelector('[data-testid="person-photo-img"]') as HTMLImageElement;
    expect(img.alt).toBe("Ana Silva");
    expect(img.className).toContain("object-cover");
    expect(img.className).toContain("object-top");
  });

  it("renders an empty frame when there is no photo", () => {
    const { container } = render(<PersonPhoto src={null} alt="Ana Silva" sizes="33vw" />);
    expect(container.querySelector('[data-testid="person-photo-img"]')).toBeNull();
    expect((container.firstElementChild as HTMLElement).className).toContain("aspect-[4/5]");
  });
});
