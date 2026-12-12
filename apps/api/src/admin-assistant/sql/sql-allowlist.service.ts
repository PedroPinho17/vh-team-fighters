import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { AssistantSqlScopeView } from "@vh/database";
import { AuditService } from "../../billing/audit.service";
import { ADMIN_SQL_VIEWS, PUBLIC_SQL_VIEWS, adminSqlAccess, type SqlViewDef } from "./sql-catalog";
import {
  CREDENTIAL_COLUMN_RE,
  ceilingColumns,
  isAllowlistScope,
  type AllowlistRow,
  type AllowlistScope,
} from "./sql-allowlist";

/** Allowlist cache per process; every save clears it at once. */
export const ALLOWLIST_CACHE_MS = 60_000;

export const SENSITIVE_CONFIRM_REQUIRED =
  "Para ligar dados pessoais ou confidenciais tens de confirmar que vão ser enviados ao fornecedor de IA.";

export type AllowlistInput = { name: string; enabled: boolean; columns: string[] };

const ALL_ON = new Proxy({}, { get: () => true });

/** Largest set of views a scope may ever use (modules ignored). */
export function scopeCeiling(scope: AllowlistScope): readonly SqlViewDef[] {
  if (scope === "public") return PUBLIC_SQL_VIEWS;
  return adminSqlAccess(scope, ALL_ON)?.views ?? [];
}

/** The views a scope could get if it had access (EDITOR today has none): its Postgres role's views. */
export function scopeCeilingIgnoringAccess(scope: AllowlistScope): readonly SqlViewDef[] {
  if (scope === "public") return PUBLIC_SQL_VIEWS;
  const direct = scopeCeiling(scope);
  if (direct.length) return direct;
  // Without the «Assistente» area, show what the content-only role would allow.
  return ADMIN_SQL_VIEWS.filter((v) => v.area?.startsWith("site."));
}

@Injectable()
export class AssistantSqlAllowlistService {
  private cache = new Map<AllowlistScope, { at: number; rows: AllowlistRow[] }>();

  constructor(
    @InjectRepository(AssistantSqlScopeView) private readonly repo: Repository<AssistantSqlScopeView>,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async rows(scope: AllowlistScope): Promise<AllowlistRow[]> {
    const hit = this.cache.get(scope);
    if (hit && Date.now() - hit.at < ALLOWLIST_CACHE_MS) return hit.rows;
    const rows = (await this.repo.find({ where: { scope } })).map((r) => ({
      viewName: r.viewName,
      enabled: r.enabled,
      columns: [...(r.columns ?? [])],
    }));
    this.cache.set(scope, { at: Date.now(), rows });
    return rows;
  }

  invalidate(): void {
    this.cache.clear();
  }

  /**
   * Replace a scope's allowlist. Everything is checked against the code ceiling: unknown
   * views or columns, credentials, and (for the public scope) anything sensitive are
   * refused; switching on a sensitive column needs `confirmSensitive`.
   */
  async save(
    scopeRaw: string,
    input: AllowlistInput[],
    actor: { id: string; role: string },
    confirmSensitive: boolean,
  ): Promise<AllowlistRow[]> {
    if (!isAllowlistScope(scopeRaw)) throw new BadRequestException("Âmbito desconhecido.");
    const scope = scopeRaw;
    if (!Array.isArray(input)) throw new BadRequestException("Lista de vistas inválida.");
    const ceiling = new Map(scopeCeilingIgnoringAccess(scope).map((v) => [v.name, v]));
    const seen = new Set<string>();
    const next: AllowlistRow[] = [];
    for (const item of input) {
      const view = ceiling.get(item?.name);
      if (!view) throw new BadRequestException(`A vista ${String(item?.name)} não pode ser usada neste âmbito.`);
      if (seen.has(view.name)) throw new BadRequestException(`A vista ${view.name} aparece repetida.`);
      seen.add(view.name);
      const allowed = ceilingColumns(view);
      const columns = [...new Set(Array.isArray(item.columns) ? item.columns : [])];
      for (const column of columns) {
        if (typeof column !== "string" || !(column in allowed) || CREDENTIAL_COLUMN_RE.test(column)) {
          throw new BadRequestException(`A coluna ${String(column)} não pode ser usada em ${view.name}.`);
        }
        if (scope === "public" && view.sensitive && column in view.sensitive) {
          throw new BadRequestException("O assistente do site só pode usar o que o site público mostra.");
        }
      }
      next.push({ viewName: view.name, enabled: Boolean(item.enabled), columns });
    }

    const before = await this.repo.find({ where: { scope } });
    const beforeOn = new Set(
      before.filter((r) => r.enabled).flatMap((r) => r.columns.map((c) => `${r.viewName}.${c}`)),
    );
    const sensitiveTurnedOn = next.flatMap((row) => {
      const view = ceiling.get(row.viewName)!;
      if (!row.enabled) return [];
      return row.columns
        .filter((c) => view.sensitive && c in view.sensitive)
        .map((c) => `${row.viewName}.${c}`)
        .filter((key) => !beforeOn.has(key));
    });
    if (sensitiveTurnedOn.length && !confirmSensitive) throw new BadRequestException(SENSITIVE_CONFIRM_REQUIRED);

    await this.repo.manager.transaction(async (tx) => {
      const repo = tx.getRepository(AssistantSqlScopeView);
      await repo.delete({ scope });
      if (next.length) {
        await repo.insert(
          next.map((row) => ({ scope, viewName: row.viewName, enabled: row.enabled, columns: [...row.columns], updatedByUserId: actor.id })),
        );
      }
      await this.audit.record(
        {
          actorUserId: actor.id,
          actorRole: actor.role,
          action: "ASSISTANT_SQL_ACCESS_UPDATE",
          entityType: "AssistantSqlScopeView",
          entityId: scope,
          metadata: {
            scope,
            before: before.map((r) => ({ view: r.viewName, enabled: r.enabled, columns: r.columns })),
            after: next.map((r) => ({ view: r.viewName, enabled: r.enabled, columns: r.columns })),
            ...(sensitiveTurnedOn.length ? { sensitiveTurnedOn } : {}),
          },
        },
        tx,
      );
    });
    this.invalidate();
    return next;
  }
}
