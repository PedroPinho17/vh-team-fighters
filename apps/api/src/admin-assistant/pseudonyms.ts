import type { AssistantToolName } from "./assistant-tool-defs";

/**
 * GDPR: real person names never leave the server. Within one assistant request each
 * distinct name gets a stable alias («Atleta #1», «Atleta #2», … in order of first
 * appearance); the model only ever sees aliases, and the final answer is mapped back
 * to the real names before it reaches the admin UI. UI tables are built server-side
 * from the real rows and never go through the model.
 */
export const PSEUDONYM_PREFIX = "Atleta #";

/**
 * Keys holding a person's name, per tool. Only these tools return people; other tools
 * reuse `name` for modalities / sponsors / plans, which are not personal data.
 */
export const PERSON_NAME_FIELDS: Partial<Record<AssistantToolName, readonly string[]>> = {
  listUnpaidMembers: ["name"],
  listOverdueMembers: ["name"],
  getMemberStatus: ["name"],
  listRecentEnrollments: ["fullName"],
  listAthletesByPaymentStatus: ["name"],
  listAthletesByRegistrationStatus: ["name"],
};

/** Tool payload fields that echo a tool argument back (kept as the model sent it). */
const ARG_ECHO_FIELDS: Partial<Record<AssistantToolName, { field: string; arg: string }>> = {
  getMemberStatus: { field: "query", arg: "name" },
};

const ALIAS_RE = /Atleta #(\d+)(?!\d)/g;

export class NamePseudonymizer {
  private readonly aliasByName = new Map<string, string>();
  private readonly nameByAlias = new Map<string, string>();

  /** Stable alias for a real name within this request. */
  aliasFor(realName: string): string {
    const key = realName.trim();
    const existing = this.aliasByName.get(key);
    if (existing) return existing;
    const alias = `${PSEUDONYM_PREFIX}${this.aliasByName.size + 1}`;
    this.aliasByName.set(key, alias);
    this.nameByAlias.set(alias, key);
    return alias;
  }

  /** Real names seen so far (for tests and defensive checks). */
  get realNames(): string[] {
    return [...this.aliasByName.keys()];
  }

  /**
   * Copy of a tool payload with every person-name field replaced by its alias.
   * `llmArgs` are the arguments exactly as the model sent them (before {@link restoreArgs}).
   */
  pseudonymizeToolResult(
    tool: string,
    payload: unknown,
    llmArgs: Record<string, unknown> = {},
  ): unknown {
    const fields = PERSON_NAME_FIELDS[tool as AssistantToolName];
    if (!fields?.length) return payload;
    const keys = new Set(fields);
    const out = this.walk(payload, keys);
    const echo = ARG_ECHO_FIELDS[tool as AssistantToolName];
    if (echo && out && typeof out === "object" && !Array.isArray(out) && echo.field in out) {
      (out as Record<string, unknown>)[echo.field] = llmArgs[echo.arg] ?? null;
    }
    return out;
  }

  /** Tool arguments with any alias the model passed replaced by the real name. */
  restoreArgs(args: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(args)) {
      out[key] = typeof value === "string" ? this.nameByAlias.get(value.trim()) ?? value : value;
    }
    return out;
  }

  /**
   * SQL written by the model with every alias put back as the real name, for use inside
   * string literals: quotes in names are doubled so a name can never end the literal.
   * Unknown aliases stay (the query then simply finds nothing).
   */
  restoreSql(sql: string): string {
    return sql.replace(ALIAS_RE, (match) => {
      const name = this.nameByAlias.get(match);
      return name ? name.replace(/'/g, "''") : match;
    });
  }

  /** Text with every occurrence of a known person name replaced by its alias. */
  pseudonymizeText(text: string, names: KnownNames): string {
    return names.replaceIn(text, (real) => this.aliasFor(real));
  }

  /** Deep copy of a value with every string passed through {@link pseudonymizeText}. */
  pseudonymizeValues<T>(value: T, names: KnownNames): T {
    if (typeof value === "string") return this.pseudonymizeText(value, names) as T;
    if (Array.isArray(value)) return value.map((item) => this.pseudonymizeValues(item, names)) as T;
    if (value && typeof value === "object") {
      const out: Record<string, unknown> = {};
      for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
        // Keys too: a column alias written by the model can hold a name.
        out[this.pseudonymizeText(key, names)] = this.pseudonymizeValues(child, names);
      }
      return out as T;
    }
    return value;
  }

  /** Model text with every known alias replaced by the real name (unknown aliases stay). */
  restoreText(text: string): string {
    return text.replace(ALIAS_RE, (match) => this.nameByAlias.get(match) ?? match);
  }

  private walk(value: unknown, keys: ReadonlySet<string>): unknown {
    if (Array.isArray(value)) return value.map((item) => this.walk(item, keys));
    if (value && typeof value === "object") {
      const out: Record<string, unknown> = {};
      for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
        out[key] =
          keys.has(key) && typeof child === "string" && child.trim() && child !== "—"
            ? this.aliasFor(child)
            : this.walk(child, keys);
      }
      return out;
    }
    return value;
  }
}

/** Text folded for name matching (lower case, no accents, runs of spaces as one), with
 * where each folded character came from in the original text. */
type Folded = { text: string; starts: number[]; ends: number[] };

function foldChar(ch: string): string {
  return ch.toLocaleLowerCase("pt-PT").normalize("NFD").replace(/\p{M}/gu, "");
}

function fold(text: string): Folded {
  const out: Folded = { text: "", starts: [], ends: [] };
  let i = 0;
  for (const ch of text) {
    const last = out.starts.length - 1;
    if (/\s/u.test(ch)) {
      if (last >= 0 && out.text.endsWith(" ")) out.ends[last] = i + ch.length;
      else {
        out.text += " ";
        out.starts.push(i);
        out.ends.push(i + ch.length);
      }
    } else {
      const folded = foldChar(ch);
      // A lone combining accent belongs to the letter before it.
      if (!folded && last >= 0) out.ends[last] = i + ch.length;
      for (const unit of folded) {
        out.text += unit;
        out.starts.push(i);
        out.ends.push(i + ch.length);
      }
    }
    i += ch.length;
  }
  return out;
}

/** Match key of a name: folded, trimmed. */
function nameKey(name: string): string {
  return fold(name.trim()).text.trim();
}

/**
 * Every person name the database knows (athletes and their guardians, members, fighters,
 * coaches, enrollment requests, backoffice users). Free SQL can rename or glue columns, so
 * text is pseudonymized by value: any occurrence of one of these names, even inside a longer
 * word (`string_agg(nome, '')`, `concat(nome, 'x')`), in any letter case and with or without
 * accents, gets the alias. Longer names are replaced first, so «Ana Silva Costa» wins over
 * «Ana Silva».
 */
export class KnownNames {
  private readonly canonical = new Map<string, string>();
  private readonly re: RegExp | null;

  constructor(names: Iterable<string>) {
    for (const raw of names) {
      const name = typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
      const key = name ? nameKey(name) : "";
      if (key.length < 3) continue;
      if (!this.canonical.has(key)) this.canonical.set(key, name);
    }
    const parts = [...this.canonical.keys()]
      .sort((a, b) => b.length - a.length || a.localeCompare(b))
      .map((key) => key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    this.re = parts.length ? new RegExp(parts.join("|"), "gu") : null;
  }

  get size(): number {
    return this.canonical.size;
  }

  replaceIn(text: string, alias: (realName: string) => string): string {
    if (!this.re || !text) return text;
    const folded = fold(text);
    let out = "";
    let from = 0;
    for (const match of folded.text.matchAll(this.re)) {
      const start = folded.starts[match.index]!;
      const end = folded.ends[match.index + match[0].length - 1]!;
      out += text.slice(from, start) + alias(this.canonical.get(match[0]) ?? text.slice(start, end));
      from = end;
    }
    return from ? out + text.slice(from) : text;
  }
}
