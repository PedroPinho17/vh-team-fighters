import { Fragment } from "react";
import { Check, X } from "lucide-react";
import {
  can,
  PERMISSION_AREA_META,
  PERMISSION_GROUPS,
  roleLabel,
  type UserRole,
} from "@vh/shared";

const MATRIX_ROLES = ["SUPER_ADMIN", "ADMIN", "PRESIDENT", "EDITOR"] as const satisfies readonly UserRole[];

function AccessCell({ allowed }: { allowed: boolean }) {
  return (
    <td className="px-2 py-2 text-center">
      <span className="inline-flex h-9 w-9 items-center justify-center" aria-hidden>
        {allowed ? <Check className="h-4 w-4 text-emerald-400" /> : <X className="h-4 w-4 text-muted" />}
      </span>
      <span className="sr-only">{allowed ? "Sim" : "Não"}</span>
    </td>
  );
}

/** Read-only matrix: areas by group × selected backoffice roles. */
export function RolePermissionsMatrix() {
  return (
    <div className="space-y-6">
      <PermissionsTable className="hidden md:block" />
      <div className="space-y-4 md:hidden">
        {MATRIX_ROLES.map((role) => (
          <RolePermissionsCard key={role} role={role} />
        ))}
      </div>
    </div>
  );
}

function PermissionsTable({ className }: { className?: string }) {
  return (
    <div className={className}>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[36rem] border-collapse text-sm">
          <caption className="sr-only">Permissões por função e área do backoffice</caption>
          <thead>
            <tr className="border-b border-line bg-panel text-left text-xs uppercase tracking-wider text-muted">
              <th scope="col" className="px-3 py-3 font-semibold">
                Área
              </th>
              {MATRIX_ROLES.map((role) => (
                <th key={role} scope="col" className="px-2 py-3 text-center font-semibold">
                  {roleLabel(role)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERMISSION_GROUPS.map((group) => (
              <Fragment key={group.key}>
                <tr className="border-b border-line bg-panel/60">
                  <th
                    scope="colgroup"
                    colSpan={1 + MATRIX_ROLES.length}
                    className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-cream/90"
                  >
                    {group.label}
                  </th>
                </tr>
                {group.areas.map((area) => (
                  <tr key={area} className="border-b border-line/70 last:border-0">
                    <th scope="row" className="px-3 py-2 text-left font-normal text-cream/90">
                      {PERMISSION_AREA_META[area].label}
                    </th>
                    {MATRIX_ROLES.map((role) => (
                      <AccessCell key={role} allowed={can(role, area)} />
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RolePermissionsCard({ role }: { role: UserRole }) {
  return (
    <article className="rounded-lg border border-line bg-panel p-4">
      <h3 className="font-semibold text-cream">{roleLabel(role)}</h3>
      <ul className="mt-3 space-y-4 text-sm">
        {PERMISSION_GROUPS.map((group) => (
          <li key={group.key}>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{group.label}</p>
            <ul className="mt-1 space-y-1">
              {group.areas.map((area) => {
                const allowed = can(role, area);
                return (
                  <li key={area} className="flex items-center justify-between gap-2 text-cream/85">
                    <span>{PERMISSION_AREA_META[area].label}</span>
                    <span className="inline-flex items-center gap-1 text-xs text-muted">
                      {allowed ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden />
                          <span className="sr-only">Sim</span>
                        </>
                      ) : (
                        <>
                          <X className="h-3.5 w-3.5" aria-hidden />
                          <span className="sr-only">Não</span>
                        </>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </article>
  );
}