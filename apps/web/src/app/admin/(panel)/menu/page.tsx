"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { AdminToast } from "@/components/admin/admin-toast";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { routeApiErrors, useFieldErrors } from "@/hooks/use-field-errors";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import {
  EMPTY_MENU_FORM,
  MENU_API_FIELDS,
  MENU_KEY_MAX,
  MENU_LABEL_MAX,
  buildMenuDeleteConfirm,
  buildMenuPayload,
  flattenMenu,
  formFromNode,
  hiddenHint,
  menuFieldErrors,
  menuItemSummary,
  moveWithinSiblings,
  parentOptions,
  suggestKey,
  type AdminNavNode,
  type MenuForm,
} from "@/lib/admin-menu";
import { authClient } from "@/lib/auth-client";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { can } from "@vh/shared";
import { TranslationStatusBadges } from "@/components/admin/translation-status-badges";
import { useTranslationSummary } from "@/hooks/use-translation-summary";
import { useDeeplStatus } from "@/hooks/use-deepl-status";
import { useAdminEditQuery, scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { normalizeRole } from "@/lib/roles";

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

export default function AdminMenuPage() {
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const allowed = can(role, "sistema.menu");
  const canTranslate = can(role, "sistema.traducoes");
  const { summary, refresh: refreshTranslationSummary } = useTranslationSummary("nav_item", canTranslate);
  const { deeplConfigured } = useDeeplStatus(canTranslate);

  const [tree, setTree] = useState<AdminNavNode[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState<AdminNavNode | null>(null);
  const [form, setForm] = useState<MenuForm>(EMPTY_MENU_FORM);
  // The key follows the label until the admin types one (never for an existing item).
  const [keyTouched, setKeyTouched] = useState(false);
  const [pageOptions, setPageOptions] = useState<
    Array<{ slug: string; title: string; status: "DRAFT" | "PUBLISHED" }>
  >([]);
  const { toast, dismiss, showError, showSuccess, saving, run } = useAdminSave();
  const menuErrors = useFieldErrors("menu");
  const formRef = useRef<HTMLFormElement>(null);

  /** Change one field and drop its error. */
  function setField<K extends keyof MenuForm>(name: K, value: MenuForm[K]) {
    setForm((f) => ({ ...f, [name]: value }));
    menuErrors.clear(name);
  }

  /** FieldError under each field, focus on the first invalid one; true when the form is valid. */
  function validateForm(): boolean {
    return !menuErrors.show(menuFieldErrors(form), formRef.current);
  }

  /** API messages about one field go under it; the rest is the toast text. */
  function showMenuApiErrors(err: unknown): string {
    const routed = routeApiErrors(err, MENU_API_FIELDS, "Não foi possível guardar o item do menu.");
    menuErrors.show(routed.fields, formRef.current);
    return routed.form || "Corrige os campos assinalados.";
  }
  const [translating, setTranslating] = useState(false);
  const { dirty, markClean } = useDirtyState(form);
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  const button = saveButtonState({
    saving: saving || translating,
    dirty,
    idleLabel: editing ? "Guardar alterações" : "Adicionar ao menu",
  });

  useAdminEditQuery({
    ready: tree !== null,
    onOpen: (id, focusTranslations) => {
      const flat = flattenMenu(tree ?? []);
      const match = flat.find(({ node }) => node.id === id);
      if (!match) return;
      void (async () => {
        await startEdit(match.node);
        if (focusTranslations) scrollToTranslationsSection();
      })();
    },
  });

  async function onSaveAndTranslate() {
    if (!dirty || saving || translating) return;
    if (editing && !dirty) return;
    if (!validateForm()) return;
    const payload = buildMenuPayload(form);
    setTranslating(true);
    try {
      const outcome = await saveAndTranslate({
        entityType: "nav_item",
        save: async () => {
          if (editing) {
            await adminFetch(`/api/admin/nav/${editing.id}`, {
              method: "PATCH",
              body: JSON.stringify(payload),
            });
            return editing.id;
          }
          const created = await adminFetch<AdminNavNode>("/api/admin/nav", {
            method: "POST",
            body: JSON.stringify(payload),
          });
          return created.id;
        },
      });
      showSuccess(outcome.message);
      resetForm();
      await load();
      void refreshTranslationSummary();
    } catch (err) {
      showError(showMenuApiErrors(err));
    } finally {
      setTranslating(false);
    }
  }

  const load = useCallback(async () => {
    try {
      const [navTree, pages] = await Promise.all([
        adminFetch<AdminNavNode[]>("/api/admin/nav"),
        adminFetch<Array<{ slug: string; title: string; status: "DRAFT" | "PUBLISHED" }>>(
          "/api/admin/nav/page-options",
        ).catch(() => []),
      ]);
      setTree(navTree);
      setPageOptions(pages);
      setLoadError("");
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Não foi possível carregar o menu.");
    }
  }, []);

  useEffect(() => {
    if (userId && allowed) void load();
  }, [userId, allowed, load]);

  function resetForm(next: MenuForm = EMPTY_MENU_FORM) {
    setEditing(null);
    setKeyTouched(false);
    setForm(next);
    markClean(next);
    menuErrors.reset();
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
    menuErrors.reset();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function startChild(parent: AdminNavNode) {
    if (!(await confirmDiscard())) return;
    resetForm({ ...EMPTY_MENU_FORM, parentId: parent.id });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function setLabel(label: string) {
    setForm((f) => ({ ...f, label, key: editing || keyTouched ? f.key : suggestKey(label) }));
    menuErrors.clear("label");
    if (!editing && !keyTouched) menuErrors.clear("key");
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving || translating) return;
    if (!validateForm()) return;
    const payload = buildMenuPayload(form);
    const ok = await run(
      () =>
        editing
          ? adminFetch(`/api/admin/nav/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) })
          : adminFetch("/api/admin/nav", { method: "POST", body: JSON.stringify(payload) }),
      { tags: ADMIN_AREA_TAGS.menu, onError: showMenuApiErrors },
    );
    if (ok) {
      void refreshTranslationSummary();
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
      void refreshTranslationSummary();
      if (editing?.id === node.id) resetForm();
      await load();
    }
  }

  if (isPending) {
    return <p className="text-muted">A carregar...</p>;
  }
  if (userId && !allowed) return null;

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
        ref={formRef}
        id="menu-form"
        onSubmit={onSubmit}
        noValidate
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
          {...menuErrors.field("label")}
        />
        <FieldError id={menuErrors.errorId("label")}>{menuErrors.errors.label}</FieldError>
        <FieldLabel htmlFor="menu-key" required>
          Chave
        </FieldLabel>
        <Input
          id="menu-key"
          value={form.key}
          maxLength={MENU_KEY_MAX}
          onChange={(e) => {
            setKeyTouched(true);
            setField("key", e.target.value);
          }}
          placeholder="ex.: faq"
          required
          {...menuErrors.field("key", "menu-key-hint")}
        />
        <FieldError id={menuErrors.errorId("key")}>{menuErrors.errors.key}</FieldError>
        <FieldHint id="menu-key-hint" className="-mt-2">
          Identificador estável (minúsculas, números, «-» e «_»). Chaves especiais reservadas:
          history, fighters, sponsors, news, events, gallery, association e a dos treinadores.
        </FieldHint>
        <FieldLabel htmlFor="menu-page-picker">Escolher página personalizada</FieldLabel>
        <select
          id="menu-page-picker"
          className={SELECT_CLASS}
          value=""
          onChange={(e) => {
            const slug = e.target.value;
            if (!slug) return;
            const page = pageOptions.find((p) => p.slug === slug);
            setForm((f) => ({
              ...f,
              href: `/${slug}`,
              label: f.label.trim() ? f.label : (page?.title ?? f.label),
            }));
            menuErrors.clear("href");
            menuErrors.clear("label");
            e.target.value = "";
          }}
        >
          <option value="">— opcional —</option>
          {pageOptions.map((page) => (
            <option key={page.slug} value={page.slug}>
              {page.title}
              {page.status === "DRAFT" ? " (rascunho)" : ""} — /{page.slug}
            </option>
          ))}
        </select>
        <FieldLabel htmlFor="menu-href">Para onde leva</FieldLabel>
        <Input
          id="menu-href"
          value={form.href}
          onChange={(e) => setField("href", e.target.value)}
          placeholder="/faq ou https://exemplo.pt (vazio = só agrupa subitens)"
          {...menuErrors.field("href")}
        />
        <FieldError id={menuErrors.errorId("href")}>{menuErrors.errors.href}</FieldError>
        <FieldLabel htmlFor="menu-parent">Dentro de</FieldLabel>
        <select
          id="menu-parent"
          className={SELECT_CLASS}
          value={form.parentId}
          disabled={hasChildren}
          onChange={(e) => setField("parentId", e.target.value)}
          {...menuErrors.field("parentId")}
        >
          <option value="">Nível principal</option>
          {parents.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <FieldError id={menuErrors.errorId("parentId")}>{menuErrors.errors.parentId}</FieldError>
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
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={button.disabled}>
            {button.label}
          </Button>
          {canTranslate && deeplConfigured ? (
            <Button
              type="button"
              variant="secondary"
              disabled={saving || translating || (!dirty && !!editing)}
              onClick={() => void onSaveAndTranslate()}
            >
              Guardar e traduzir
            </Button>
          ) : null}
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
                {canTranslate ? (
                  <TranslationStatusBadges
                    summary={summary?.items[node.id]}
                    onClick={() => {
                      void startEdit(node);
                      scrollToTranslationsSection();
                    }}
                  />
                ) : null}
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
