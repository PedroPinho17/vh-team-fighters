import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { readFeatureSource } from "./feature-source";

const root = mkdtempSync(join(tmpdir(), "feature-source-"));
const write = (rel: string, text: string) => {
  const path = join(root, rel);
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
  return path;
};

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("readFeatureSource", () => {
  it("reads a file with no sibling folder on its own", () => {
    expect(readFeatureSource(write("single.tsx", "only"))).toBe("only");
  });

  it("adds the sources of the folder named after the component, skipping specs", () => {
    const entry = write("grid.tsx", "entry");
    write("grid/b.tsx", "part b");
    write("grid/a.ts", "part a");
    write("grid/nested/c.tsx", "part c");
    write("grid/a.spec.ts", "spec");
    write("grid/notes.md", "doc");
    expect(readFeatureSource(entry)).toBe("entry\npart a\npart b\npart c");
  });

  it("adds the private _folders of a route page", () => {
    const page = write("route/page.tsx", "page");
    write("route/_feature/x.tsx", "x");
    write("route/other/y.tsx", "not a part");
    expect(readFeatureSource(page)).toBe("page\nx");
  });
});
