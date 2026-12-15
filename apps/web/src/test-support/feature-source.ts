import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";

/**
 * Source of a screen for the source guards in the specs. A big screen is split into a thin
 * entry file plus a sibling folder with its parts: `members-grid.tsx` + `members-grid/`, or a
 * route's `page.tsx` + a private `_<feature>/` folder. The guard reads all of it as one text,
 * so it keeps checking the screen wherever each piece now lives. A file without such a folder
 * is read on its own.
 */
export function readFeatureSource(file: string): string {
  const dir = dirname(file);
  const name = basename(file).replace(/\.tsx?$/, "");
  const folders =
    name === "page"
      ? readdirSync(dir).filter((entry) => entry.startsWith("_"))
      : [name];
  const parts = [readFileSync(file, "utf8")];
  for (const folder of folders) {
    const path = join(dir, folder);
    if (existsSync(path) && statSync(path).isDirectory()) {
      parts.push(...sourceFiles(path).map((f) => readFileSync(f, "utf8")));
    }
  }
  return parts.join("\n");
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir)
    .sort()
    .flatMap((entry) => {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) return sourceFiles(path);
      return /\.tsx?$/.test(entry) && !/\.spec\.tsx?$/.test(entry) ? [path] : [];
    });
}
