"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { AdminToast } from "@/components/admin/admin-toast";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { FieldLabel } from "@/components/ui/field";
import { focusFirstInvalidField } from "@/lib/form-ux";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import {
  EMPTY_MENU_FORM,
  MENU_KEY_MAX,
  MENU_LABEL_MAX,
  buildMenuDeleteConfirm,
  buildMenuPayload,
  flattenMenu,
  formFromNode,
  hiddenHint,
  menuItemSummary,
  moveWithinSiblings,
  parentOptions,
  suggestKey,
  validateMenuForm,
  type AdminNavNode,
  type MenuForm,
} from "@/lib/admin-menu";
import { authClient } from "@/lib/auth-client";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { isAdminOrAbove, normalizeRole } from "@/lib/roles";

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

export default function AdminMenuPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const allowed = isAdminOrAbove(role);

  const [tree, setTree] = useState<AdminNavNode[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState<AdminNavNode | null>(null);
  const [form, setForm] = useState<MenuForm>(EMPTY_MENU_FORM);
  // The key follows the label until the admin types one (never for an existing item).
  const [keyTouched, setKeyTouched] = useState(false);
  const { toast, dismiss, showError, saving, run } = useAdminSave();
  const { dirty, markClean } = useDirtyState(form);
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  const button = saveButtonState({
    saving,
    dirty,
    idleLabel: editing ? "Guardar alterações" : "Adicionar ao menu",
  });

  const load = useCallback(async () => {
    try {
      setTree(await adminFetch<AdminNavNode[]>("/api/admin/nav"));
      setLoadError("");
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Não foi possível carregar o menu.");
    }
  }, []);

  useEffect(() => {
    if (!isPending && session && !allowed) router.replace("/admin");
  }, [isPending, session, allowed, router]);

  useEffect(() => {
    if (session && allowed) void load();
  }, [session, allowed, load]);

  function resetForm(next: MenuForm = EMPTY_MENU_FORM) {
    setEditing(null);
    setKeyTouched(false);
    setForm(next);
    markClean(next);
  }

  async function confirmDiscard(): Promise<boolean> {
    return !(dirty || translationDirty) || (await confirm({ text: ADMIN_DISCARD_CONFIRM }));
  }

  async function startEdit(node: AdminNavNode) {
    if (!(await confirmDiscard())) return;
    const next = formFromNode(node);
    setEditing(node);
    setKeyTouched(true);
    setForm(next);
    markClean(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function startChild(parent: AdminNavNode) {
    if (!(await confirmDiscard())) return;
    resetForm({ ...EMPTY_MENU_FORM, parentId: parent.id });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function setLabel(label: string) {
    setForm((f) => ({ ...f, label, key: editing || keyTouched ? f.key : suggestKey(label) }));
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving) return;
    const formEl = e.currentTarget;
    if (!formEl.checkValidity()) {
      formEl.reportValidity();
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const problem = validateMenuForm(form);
    if (problem) {
      showError(problem);
      return;
    }
    const payload = buildMenuPayload(form);
    const ok = await run(
      () =>
        editing
          ? adminFetch(`/api/admin/nav/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) })
          : adminFetch("/api/admin/nav", { method: "POST", body: JSON.stringify(payload) }),
      { tags: ADMIN_AREA_TAGS.menu },
    );
    if (ok) {
      resetForm();
      await load();
    }
  }

  async function toggleVisible(node: AdminNavNode) {
    const ok = await run(
      () =>
        adminFetch(`/api/admin/nav/${node.id}`, {
          method: "PATCH",
          body: JSON.stringify({ visible: !node.visible }),
        }),
      { tags: ADMIN_AREA_TAGS.menu },
    );
    if (ok) await load();
  }

  async function move(siblings: AdminNavNode[], node: AdminNavNode, direction: -1 | 1) {
    const items = moveWithinSiblings(siblings, node.id, direction);
    if (!items) return;
    const ok = await run(
      () => adminFetch("/api/admin/nav/reorder", { method: "PUT", body: JSON.stringify({ items }) }),
      { tags: ADMIN_AREA_TAGS.menu },
    );
    if (ok) await load();
  }

  async function remove(node: AdminNavNode) {
    if (!(await confirmDanger({ text: buildMenuDeleteConfirm(node) }))) return;
    const ok = await run(() => adminFetch(`/api/admin/nav/${node.id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.menu,
      kind: "delete",
    });
    if (ok) {
      if (editing?.id === node.id) resetForm();
      await load();
    }
  }

  if (isPending) {
    return <p className="text-muted">A carregar...</p>;
  }
  if (session && !allowed) return null;

  const rows = flattenMenu(tree ?? []);
  const parents = parentOptions(tree ?? [], editing);
  const hasChildren = (editing?.children.length ?? 0) > 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl">Menu</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Define o menu do cabeçalho do site: itens, ordem e subitens (um nível). Páginas de módulos
            desativados ou sem conteúdo não aparecem para os visitantes, mesmo estando ativas aqui.
          </p>
        </div>
        {(editing || dirty) && (
          <Button
            type="button"
            variant="secondary"
            onClick={async () => {
              if (await confirmDiscard()) resetForm();
            }}
          >
            Novo item
          </Button>
        )}
      </div>

      {loadError && (
        <p role="alert" className="border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-100">
          {loadError}
        </p>
      )}

      <form
        onSubmit={onSubmit}
        className="grid max-w-xl gap-3 border border-line bg-panel p-4 sm:p-5 text-cream"
      >
        <p className="text-sm font-semibold text-muted">
          {editing ? `A editar «${editing.label}»` : form.parentId ? "Novo subitem" : "Novo item"}
        </p>
        <FieldLabel htmlFor="menu-label" required>
          Nome no menu
        </FieldLabel>
        <Input
          id="menu-label"
          value={form.label}
          maxLength={MENU_LABEL_MAX}
          onChange={(e) => setLabel(e.target.value)}
          required
        />
        <FieldLabel htmlFor="menu-key" required>
          Chave
        </FieldLabel>
        <Input
          id="menu-key"
          value={form.key}
          maxLength={MENU_KEY_MAX}
          onChange={(e) => {
            setKeyTouched(true);
            setForm((f) => ({ ...f, key: e.target.value }));
          }}
          placeholder="ex.: faq"
          required
        />
        <p className="-mt-2 text-xs text-muted">
          Identificador estável (minúsculas, números, «-» e «_»). Chaves especiais reservadas:
          history, fighters, sponsors, news, events, gallery, association e a dos treinadores.
        </p>
        <FieldLabel htmlFor="menu-href">Para onde leva</FieldLabel>
        <Input
          id="menu-href"
          value={form.href}
          onChange={(e) => setForm((f) => ({ ...f, href: e.target.value }))}
          placeholder="/faq ou https://exemplo.pt (vazio = só agrupa subitens)"
        />
        <FieldLabel htmlFor="menu-parent">Dentro de</FieldLabel>
        <select
          id="menu-parent"
          className={SELECT_CLASS}
          value={form.parentId}
          disabled={hasChildren}
          onChange={(e) => setForm((f) => ({ ...f, parentId: e.target.value }))}
        >
          <option value="">Nível principal</option>
          {parents.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        {hasChildren && (
          <p className="-mt-2 text-xs text-muted">
            Este item tem subitens, por isso fica no nível principal.
          </p>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.visible}
            onChange={(e) => setForm((f) => ({ ...f, visible: e.target.checked }))}
          />
          Visível no site
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.openInNewTab}
            onChange={(e) => setForm((f) => ({ ...f, openInNewTab: e.target.checked }))}
          />
          Abrir num novo separador (links externos abrem sempre num novo separador)
        </label>
        <div className="flex gap-2">
          <Button type="submit" disabled={button.disabled}>
            {button.label}
          </Button>
          {(editing || dirty) && (
            <Button type="button" variant="outline" onClick={() => resetForm()}>
              Cancelar
            </Button>
          )}
        </div>
      </form>

      {editing && (
        <EntityTranslationsPanel
          entityType="nav_item"
          entityId={editing.id}
          disabled={dirty}
          onDirtyChange={setTranslationDirty}
          disabledReason={UNSAVED_PT_REASON}
          fields={[{ field: "label", ptValue: form.label }]}
        />
      )}

      <AdminListBody
        loading={tree === null && !loadError}
        empty={!!tree && rows.length === 0}
        emptyTitle="O menu está vazio."
        emptyDescription="Enquanto não houver itens, o site usa o menu por defeito."
        skeletonRows={4}
        skeletonCols={1}
      >
      <ul className="space-y-2" aria-label="Itens do menu">
        {rows.map(({ node, depth, siblings, index }) => {
          const hint = hiddenHint(node);
          return (
            <li
              key={node.id}
              style={{ "--depth": depth } as CSSProperties}
              className="ml-[calc(var(--depth)*0.75rem)] flex flex-wrap items-start justify-between gap-4 border border-line bg-panel p-4 text-sm text-cream sm:ml-[calc(var(--depth)*1.75rem)]"
            >
              <div className="min-w-0">
                <p className={node.visible ? "font-medium" : "font-medium text-muted line-through"}>
                  {node.label}
                </p>
                <p className="mt-1 break-all text-xs text-muted">{menuItemSummary(node)}</p>
                {hint && (
                  <p className="mt-1 text-xs text-amber-200">
                    {hint.text}{" "}
                    <Link href={hint.href} className="underline underline-offset-2 hover:text-amber-100">
                      {hint.linkLabel}
                    </Link>
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={saving || index === 0}
                  aria-label={`Subir «${node.label}»`}
                  onClick={() => move(siblings, node, -1)}
                >
                  ↑
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={saving || index === siblings.length - 1}
                  aria-label={`Descer «${node.label}»`}
                  onClick={() => move(siblings, node, 1)}
                >
                  ↓
                </Button>
                <Button size="sm" variant="outline" disabled={saving} onClick={() => toggleVisible(node)}>
                  {node.visible ? "Ocultar" : "Mostrar"}
                </Button>
                {depth === 0 && (
                  <Button size="sm" variant="outline" disabled={saving} onClick={() => startChild(node)}>
                    + Subitem
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => startEdit(node)}>
                  Editar
                </Button>
                <Button size="sm" variant="destructive" disabled={saving} onClick={() => remove(node)}>
                  Apagar
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      </AdminListBody>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
