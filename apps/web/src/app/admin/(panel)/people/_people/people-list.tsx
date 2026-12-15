"use client";

import { Button } from "@/components/ui/button";
import { TranslationStatusBadges } from "@/components/admin/translation-status-badges";
import { scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { HomeFeaturedToggle } from "@/components/admin/home-featured-toggle";
import { mediaUrl } from "@/lib/utils";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { shouldHandleRowDoubleClick } from "@/lib/admin-row-dblclick";
import { personModalityChips } from "@/lib/people-form";
import { roleLabel } from "./utils";
import type { PeopleState } from "./use-people";

/** Title, «Novo registo» and the list of people. */
export function PeopleList({ screen }: { screen: PeopleState }) {
  const {
    featuredMax,
    canTranslate,
    summary,
    people,
    modalities,
    saving,
    loading,
    modalOpen,
    editingId,
    openNew,
    startEdit,
    toggleHome,
    remove,
    featuredCoaches,
    featuredFighters,
  } = screen;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl sm:text-5xl">Lutadores / Treinadores</h1>
        <Button type="button" onClick={openNew}>
          Novo registo
        </Button>
      </div>

      <AdminListBody
        loading={loading}
        empty={!loading && people.length === 0}
        emptyTitle="Ainda não há lutadores nem treinadores"
        emptyDescription="Cria o primeiro registo."
        actionLabel="Novo registo"
        onAction={openNew}
        skeletonRows={4}
        skeletonCols={3}
      >
        <p className="mb-3 text-sm text-muted" aria-live="polite">
          Na página inicial — treinadores em destaque: {featuredCoaches}
          {featuredCoaches === 0 ? ` (sem nenhum marcado, mostra os ${featuredMax} primeiros publicados)` : ""}
          {" · "}
          lutadores em destaque: {featuredFighters}
          {featuredFighters === 0 ? ` (sem nenhum marcado, mostra os ${featuredMax} primeiros publicados)` : ""}
        </p>
        <div className="space-y-3">
          {[...people]
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
            .map((p) => {
              const chips = personModalityChips(p, modalities);
              return (
                <div
                  key={p.id}
                  className="flex cursor-pointer flex-col gap-3 border border-line bg-panel p-4 text-cream hover:bg-panel-2/50 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                  onDoubleClick={(e) => {
                    if (shouldHandleRowDoubleClick(e)) void startEdit(p);
                  }}
                >
                  <div className="flex min-w-0 gap-4">
                    {mediaUrl(p.photoKey) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={mediaUrl(p.photoKey)!}
                        alt={p.name}
                        className="h-16 w-16 shrink-0 object-cover"
                      />
                    ) : null}
                    <div className="min-w-0 break-words">
                      <p className="font-semibold">
                        {p.name} · {roleLabel(p.role)}
                        {!p.published && <span className="ml-2 text-xs text-muted">rascunho</span>}
                        {p.published && !p.publicationConsent && (
                          <span className="ml-2 text-xs text-muted">sem autorização</span>
                        )}
                      </p>
                      {canTranslate ? (
                        <TranslationStatusBadges
                          summary={summary?.items[p.id]}
                          onClick={() => {
                            void startEdit(p);
                            scrollToTranslationsSection();
                          }}
                        />
                      ) : null}
                      <p className="text-sm text-cream/85">{p.bio}</p>
                      {chips.length > 0 ? (
                        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Modalidades">
                          {chips.map((m, index) => (
                            <li
                              key={m.id}
                              className={
                                index === 0
                                  ? "border border-accent bg-accent/15 px-2 py-0.5 text-xs uppercase tracking-wider text-accent-bright"
                                  : "border border-line-strong px-2 py-0.5 text-xs text-cream/75"
                              }
                            >
                              {m.name}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
                    <HomeFeaturedToggle
                      name={p.name}
                      featured={p.featuredOnHome === true}
                      disabled={saving || (modalOpen && editingId === p.id)}
                      disabledReason={
                        modalOpen && editingId === p.id
                          ? "Altera na janela em edição e guarda."
                          : undefined
                      }
                      onToggle={(next) => toggleHome(p, next)}
                    />
                    <Button size="sm" variant="outline" onClick={() => startEdit(p)}>
                      Editar
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => remove(p.id, p.name)}>
                      Apagar
                    </Button>
                  </div>
                </div>
              );
            })}
        </div>
      </AdminListBody>
    </>
  );
}
