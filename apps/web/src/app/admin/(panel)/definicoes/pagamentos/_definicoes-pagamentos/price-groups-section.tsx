"use client";

import { formatCentsAsEuros } from "@vh/shared";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { ResponsiveTable } from "@/components/admin/responsive-table";
import { Button } from "@/components/ui/button";
import type { DefinicoesPagamentosState } from "./use-definicoes-pagamentos";

/** «Grupos de preços»: simulator and the groups table. */
export function PriceGroupsSection({ screen }: { screen: DefinicoesPagamentosState }) {
  const {
    simGroupA,
    setSimGroupA,
    simGroupB,
    setSimGroupB,
    groups,
    busy,
    sortedGroups,
    activeGroups,
    openNewGroup,
    openEditGroup,
    deleteGroup,
    priceSimulator,
  } = screen;
  return (
    <div className="space-y-4 border border-line bg-panel p-5 text-cream">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Grupos de preços</h2>
        <Button type="button" size="sm" variant="secondary" onClick={openNewGroup}>
          Novo grupo
        </Button>
      </div>
      <p className="text-sm text-muted">
        Cada modalidade fica associada a um grupo. Com mais do que um grupo ativo, o atleta paga o
        mensal mais alto do grupo principal e os restantes como adicional (ou o valor do adicional
        definido no grupo).
      </p>
      {activeGroups.length > 0 && (
        <div className="rounded-md border border-line bg-ink/40 p-3 text-sm">
          <p className="font-medium text-cream">Simulador</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <select
              className="h-11 rounded-md border border-line-strong bg-field px-3 text-sm text-cream"
              value={simGroupA}
              onChange={(e) => setSimGroupA(e.target.value)}
            >
              {activeGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <select
              className="h-11 rounded-md border border-line-strong bg-field px-3 text-sm text-cream"
              value={simGroupB}
              onChange={(e) => setSimGroupB(e.target.value)}
            >
              <option value="">— Só um grupo —</option>
              {activeGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
          {priceSimulator && (
            <p className="mt-2 text-cream/90">
              Mensalidade sugerida:{" "}
              <strong>{formatCentsAsEuros(priceSimulator.suggestedAmountCents)} €</strong>
            </p>
          )}
        </div>
      )}
      <AdminListBody
        loading={false}
        empty={!groups.length}
        emptyTitle="Sem grupos de preços."
        emptyDescription="Cria pelo menos um para associar às modalidades."
        actionLabel="Novo grupo"
        onAction={openNewGroup}
        skeletonRows={4}
        skeletonCols={5}
      >
      <ResponsiveTable
        label="Grupos de preços"
        variant="plain"
        rows={sortedGroups}
        rowKey={(g) => g.id}
        minTableWidth={640}
        columns={[
          {
            key: "name",
            header: "Nome",
            card: "title",
            cell: (g) => <p className="font-medium">{g.name}</p>,
          },
          {
            key: "monthly",
            header: "Mensal",
            className: "whitespace-nowrap",
            cell: (g) => `${formatCentsAsEuros(g.monthlyPriceCents)} €`,
          },
          {
            key: "addon",
            header: "Adicional",
            className: "whitespace-nowrap",
            cell: (g) => (g.addOnPriceCents != null ? `${formatCentsAsEuros(g.addOnPriceCents)} €` : "—"),
          },
          {
            key: "state",
            header: "Estado",
            card: "badge",
            className: "text-xs text-muted",
            cell: (g) => (g.active ? "Ativo" : "Inativo"),
          },
        ]}
        actions={(g) => (
          <>
            <Button type="button" size="sm" variant="outline" onClick={() => openEditGroup(g)}>
              Editar
            </Button>
            <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={() => deleteGroup(g)}>
              Eliminar
            </Button>
          </>
        )}
      />
      </AdminListBody>
    </div>
  );
}
