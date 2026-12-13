import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PUBLIC_LOCALES } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { headerLabels, publicChatCopy } from "@/lib/public-ui-labels";

const src = (rel: string) => readFileSync(join(__dirname, "..", rel), "utf8");

describe("public UI labels", () => {
  it("picks the header, language and chat texts of each language", () => {
    for (const locale of PUBLIC_LOCALES) {
      const copy = t(locale);
      const header = headerLabels(copy);
      expect(header.enroll).toBe(copy.cta.enroll);
      expect(header.language).toBe(copy.language);
      expect(header.nav).toBe(copy.nav);
      const chat = publicChatCopy(copy);
      expect(chat.title).toBe(copy.assistant.title);
      expect(chat.questions).toEqual(copy.chatQuestions);
    }
  });

  // Every public page ships these client components: importing the dictionary here would send
  // all four languages to the browser again (bigger JavaScript, slower on phones).
  it.each([
    "components/site-header.tsx",
    "components/language-select.tsx",
    "components/public-chat-widget.tsx",
    "components/weekly-schedule.tsx",
    "lib/public-ui-labels.ts",
  ])("%s does not import the i18n dictionary at run time", (file) => {
    const code = src(file);
    expect(code).not.toMatch(/^import\s+\{[^}]*\}\s+from\s+"@\/lib\/i18n";/m);
    expect(code).not.toMatch(/^import\s+\*\s+as\s+\w+\s+from\s+"@\/lib\/i18n";/m);
  });
});
