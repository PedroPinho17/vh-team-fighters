"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Plus, QrCode, Tags } from "lucide-react";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { MenuCategoriesModal, type MenuCategoryPayload } from "@/components/admin/association-menu-categories-modal";
import { MenuItemModal, type MenuItemPayload } from "@/components/admin/association-menu-item-modal";
import { MenuQrModal } from "@/components/admin/association-menu-qr";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import { Button, buttonVariants } from "@/components/ui/button";
import { publishSite, useAdminSave } from "@/hooks/use-admin-save";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { adminFetch } from "@/lib/admin-api";
import { publicGet } from "@/lib/api";
import {
  formatMenuPrice,
  MENU_PATH,
  menuInitials,
  menuPublicUrl,
  moveId,
  sortMenuItems,
  type AdminMenu,
  type AdminMenuCategory,
  type AdminMenuItem,
  type PublicMenu,
} from "@/lib/association-menu";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { getPublicModules } from "@/lib/modules";
import { cn, mediaUrl } from "@/lib/utils";

const API = "/api/admin/associacao/ementa";
const TAGS = ADMIN_AREA_TAGS.associacao;
const ALL = "todos";

type ItemModalState = { item: AdminMenuItem | null } | null;

function AvailabilitySwitch({
  item,
  disabled,
  onToggle,
}: {
  item: AdminMenuItem;
  disabled: boolean;
  onToggle: (item: AdminMenuItem) => void;
}) {
  const on = item.available;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`${item.name}: ${on ? "disponível" : "esgotado"}`}
      disabled={disabled}
      onClick={() => onToggle(item)}
      className="inline-flex min-h-11 items-center gap-2 rounded-md px-1 text-xs font-medium disabled:opacity-60"
    >
      <span
        aria-hidden
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 rounded-full border transition-colors",
          on ? "border-emerald-500 bg-emerald-600" : "border-line-strong bg-panel-2",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-4.5 w-4.5 rounded-full bg-cream shadow transition-[left]",
            on ? "left-[1.375rem]" : "left-0.5",
          )}
        />
      </span>
      <span className={cn("w-16 text-left", on ? "text-emerald-400" : "text-accent-bright")}>
        {on ? "Disponível" : "Esgotado"}
      </span>
    </button>
  );
}

export default function AdminAssociacaoEmentaPage() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [categories, setCategories] = useState<AdminMenuCategory[]>([]);
  const [items, setItems] = useState<AdminMenuItem[]>([]);
  const [filter, setFilter] = useState<string>(ALL);
  const [itemModal, setItemModal] = useState<ItemModalState>(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [logoUrl, setLogoUrl] = useState("/logo.png");
  const [pending, setPending] = useState<Set<string>>(() => new Set());
  const { saving, run, showError, showSuccess } = useAdminSave();
  const { loading, runLoad } = useListLoading(true);

  const load = useCallback(async () => {
    const data = await adminFetch<AdminMenu>(API);
    setCategories(data.categories);
    setItems(data.items);
  }, []);

  useEffect(() => {
    getPublicModules()
      .then((m) => setEnabled(m.association_menu))
      .catch(() => setEnabled(false));
  }, []);

  useEffect(() => {
    if (!enabled) return;
    runLoad(load).catch(console.error);
    publicGet<PublicMenu>("/api/public/associacao/ementa")
      .then((menu) => {
        const logo = mediaUrl(menu.associationLogoKey);
        if (logo) setLogoUrl(logo);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once the module is on
  }, [enabled]);

  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const i of items) out[i.categoryId] = (out[i.categoryId] ?? 0) + 1;
    return out;
  }, [items]);

  const categoryName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const sorted = useMemo(() => sortMenuItems(items, categories), [items, categories]);
  const visible = filter === ALL ? sorted : sorted.filter((i) => i.categoryId === filter);

  useEffect(() => {
    if (filter !== ALL && !categories.some((c) => c.id === filter)) setFilter(ALL);
  }, [categories, filter]);

  async function mutate(call: () => Promise<unknown>, kind: "save" | "delete" = "save") {
    const ok = await run(call, { tags: TAGS, kind });
    if (ok) await load().catch(console.error);
    return ok;
  }

  function saveItem(payload: MenuItemPayload) {
    const editing = itemModal?.item;
    return mutate(() =>
      adminFetch(editing ? `${API}/pratos/${editing.id}` : `${API}/pratos`, {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify(payload),
      }),
    );
  }

  function deleteItem(item: AdminMenuItem) {
    return mutate(() => adminFetch(`${API}/pratos/${item.id}`, { method: "DELETE" }), "delete");
  }

  /** One click, optimistic: the switch flips at once and goes back if the API refuses. */
  async function toggleAvailability(item: AdminMenuItem) {
    if (pending.has(item.id)) return;
    const available = !item.available;
    setPending((p) => new Set(p).add(item.id));
    setItems((list) => list.map((i) => (i.id === item.id ? { ...i, available } : i)));
    try {
      await adminFetch(`${API}/pratos/${item.id}/disponibilidade`, {
        method: "PATCH",
        body: JSON.stringify({ available }),
      });
      const published = await publishSite(TAGS);
      showSuccess(
        available ? `«${item.name}» voltou à ementa.` : `«${item.name}» aparece como esgotado.`,
        published ? undefined : { link: false },
      );
    } catch (err) {
      setItems((list) => list.map((i) => (i.id === item.id ? { ...i, available: item.available } : i)));
      showError(err instanceof Error ? err.message : null);
    } finally {
      setPending((p) => {
        const next = new Set(p);
        next.delete(item.id);
        return next;
      });
    }
  }

  async function moveItem(item: AdminMenuItem, direction: -1 | 1) {
    const siblings = sorted.filter((i) => i.categoryId === item.categoryId).map((i) => i.id);
    const ids = moveId(siblings, item.id, direction);
    if (ids.join() === siblings.join()) return;
    const order = new Map(ids.map((id, index) => [id, index + 1]));
    setItems((list) => list.map((i) => (order.has(i.id) ? { ...i, sortOrder: order.get(i.id)! } : i)));
    await mutate(() =>
      adminFetch(`${API}/pratos/reordenar`, { method: "PATCH", body: JSON.stringify({ ids }) }),
    );
  }

  function createCategory(payload: MenuCategoryPayload) {
    return mutate(() => adminFetch(`${API}/categorias`, { method: "POST", body: JSON.stringify(payload) }));
  }

  function updateCategory(id: string, payload: MenuCategoryPayload) {
    return mutate(() =>
      adminFetch(`${API}/categorias/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
    );
  }

  function deleteCategory(category: AdminMenuCategory) {
    return mutate(() => adminFetch(`${API}/categorias/${category.id}`, { method: "DELETE" }), "delete");
  }

  function moveCategory(id: string, direction: -1 | 1) {
    const ids = moveId(
      categories.map((c) => c.id),
      id,
      direction,
    );
    return mutate(() =>
      adminFetch(`${API}/categorias/reordenar`, { method: "PATCH", body: JSON.stringify({ ids }) }),
    );
  }

  const origin =
    process.env.NEXT_PUBLIC_APP_URL || (typeof window !== "undefined" ? window.location.origin : "");
  const defaultCategoryId = filter !== ALL ? filter : (categories[0]?.id ?? "");

  if (enabled === null) return <TableSkeleton rows={5} cols={4} />;

  if (!enabled) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="font-display text-4xl sm:text-5xl">Ementa</h1>
        <p className="text-muted">
          A ementa digital está desligada. Um Super Admin liga-a em Módulos, em «Ementa da
          Associação».
        </p>
        <Link href="/admin/modulos" className={buttonVariants({ variant: "secondary" })}>
          Abrir Módulos
        </Link>
      </div>
    );
  }

  const tabs = [
    { id: ALL, label: "Todos", count: items.length },
    ...categories.map((c) => ({ id: c.id, label: c.name, count: counts[c.id] ?? 0 })),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-4xl sm:text-5xl">Ementa</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 px-2.5 py-0.5 text-xs text-emerald-400">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Ativa
            </span>
          </div>
          <p className="mt-2 text-sm text-muted">
            O que mudares aqui aparece logo em{" "}
            <a href={MENU_PATH} target="_blank" rel="noreferrer" className="text-cream underline">
              {MENU_PATH}
            </a>
            .
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">
          <Button type="button" variant="outline" onClick={() => setQrOpen(true)}>
            <QrCode className="h-4 w-4" aria-hidden />
            QR Code para imprimir
          </Button>
          <Button type="button" variant="outline" onClick={() => setCategoriesOpen(true)}>
            <Tags className="h-4 w-4" aria-hidden />
            Gerir categorias
          </Button>
          <Button
            type="button"
            disabled={loading}
            onClick={() => (categories.length ? setItemModal({ item: null }) : setCategoriesOpen(true))}
          >
            <Plus className="h-4 w-4" aria-hidden />
            Novo prato
          </Button>
        </div>
      </div>

      {categories.length > 0 ? (
        <div role="tablist" aria-label="Filtrar por categoria" className="flex gap-2 overflow-x-auto pb-1">
          {tabs.map((t) => {
            const active = filter === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(t.id)}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md border px-3 text-sm transition",
                  active
                    ? "border-accent bg-accent/15 text-accent-bright"
                    : "border-line-strong text-cream hover:border-accent",
                )}
              >
                {t.label}
                <span className="text-xs text-muted">{t.count}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <AdminListBody
        loading={loading}
        empty={!loading && visible.length === 0}
        emptyTitle={categories.length === 0 ? "Ainda não há categorias" : "Ainda não há pratos aqui"}
        emptyDescription={
          categories.length === 0
            ? "Começa por criar as categorias da ementa, por exemplo Pratos do dia e Bebidas."
            : "Adiciona o primeiro prato desta lista."
        }
        actionLabel={categories.length === 0 ? "Gerir categorias" : "Novo prato"}
        onAction={() => (categories.length === 0 ? setCategoriesOpen(true) : setItemModal({ item: null }))}
        skeletonRows={5}
        skeletonCols={4}
      >
        <ul className="divide-y divide-line border border-line bg-panel">
          {visible.map((item) => {
            const siblings = sorted.filter((i) => i.categoryId === item.categoryId);
            const position = siblings.findIndex((i) => i.id === item.id);
            const photo = mediaUrl(item.imageUrl);
            return (
              <li
                key={item.id}
                className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 p-3 text-sm text-cream sm:grid-cols-[auto_1fr_auto_auto_auto]"
              >
                {photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photo}
                    alt=""
                    className={cn("h-12 w-12 object-cover", !item.available && "opacity-50 grayscale")}
                  />
                ) : (
                  <span
                    aria-hidden
                    className="flex h-12 w-12 items-center justify-center bg-panel-2 font-display text-lg text-muted"
                  >
                    {menuInitials(item.name)}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    <span className={cn(!item.available && "text-muted line-through")}>{item.name}</span>
                    {item.featured ? (
                      <span className="rounded border border-accent/50 px-1.5 text-[11px] text-accent-bright">
                        Prato do dia
                      </span>
                    ) : null}
                  </p>
                  {item.description ? (
                    <p className="truncate text-xs text-muted">{item.description}</p>
                  ) : null}
                  <p className="text-xs text-muted">
                    {categoryName.get(item.categoryId) ?? "Sem categoria"} · {formatMenuPrice(item.priceCents)}
                  </p>
                </div>
                <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1 sm:contents">
                  <AvailabilitySwitch
                    item={item}
                    disabled={pending.has(item.id)}
                    onToggle={(i) => void toggleAvailability(i)}
                  />
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="min-h-11 min-w-11"
                      disabled={saving || position <= 0}
                      aria-label={`Subir «${item.name}»`}
                      onClick={() => void moveItem(item, -1)}
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="min-h-11 min-w-11"
                      disabled={saving || position === siblings.length - 1}
                      aria-label={`Descer «${item.name}»`}
                      onClick={() => void moveItem(item, 1)}
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="ml-auto min-h-11 sm:ml-0"
                    onClick={() => setItemModal({ item })}
                  >
                    Editar
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      </AdminListBody>

      {itemModal ? (
        <MenuItemModal
          item={itemModal.item}
          categories={categories}
          defaultCategoryId={defaultCategoryId}
          saving={saving}
          onSave={saveItem}
          onDelete={deleteItem}
          onClose={() => setItemModal(null)}
        />
      ) : null}

      {categoriesOpen ? (
        <MenuCategoriesModal
          categories={categories}
          itemCounts={counts}
          busy={saving}
          onCreate={createCategory}
          onUpdate={updateCategory}
          onDelete={deleteCategory}
          onMove={moveCategory}
          onClose={() => setCategoriesOpen(false)}
        />
      ) : null}

      {qrOpen ? (
        <MenuQrModal
          url={menuPublicUrl(origin)}
          logoUrl={logoUrl}
          categories={categories.filter((c) => (counts[c.id] ?? 0) > 0).map((c) => ({ slug: c.slug, name: c.name }))}
          onClose={() => setQrOpen(false)}
        />
      ) : null}
    </div>
  );
}
