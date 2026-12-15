"use client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { ORDER_FIELD_HINT } from "@/lib/next-list-order";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { formatDate } from "@vh/shared";
import { parsePersonTitles } from "@/lib/people-form";
import type { PeopleState } from "./use-people";

/** Weight, titles, photo, order, consent and visibility. */
export function PersonProfileFields({ screen }: { screen: PeopleState }) {
  const {
    featuredMax,
    editingId,
    form,
    setForm,
    photoKey,
    setPhotoKey,
    fieldErrors,
    setFieldErrors,
  } = screen;
  return (
    <>
      <FieldLabel htmlFor="people-weight">Peso (kg)</FieldLabel>
      <Input
        id="people-weight"
        type="number"
        step="0.1"
        inputMode="decimal"
        value={form.weightKg}
        onChange={(e) => setForm((f) => ({ ...f, weightKg: e.target.value }))}
      />
      <FieldLabel htmlFor="people-titles">Conquistas e títulos</FieldLabel>
      <Textarea
        id="people-titles"
        rows={4}
        value={form.titles}
        onChange={(e) => setForm((f) => ({ ...f, titles: e.target.value }))}
        aria-describedby="people-titles-hint people-titles-preview"
      />
      <FieldHint id="people-titles-hint">Uma conquista por linha.</FieldHint>
      {parsePersonTitles(form.titles).length > 0 ? (
        <ul
          id="people-titles-preview"
          className="flex flex-wrap gap-2"
          aria-label="Pré-visualização das conquistas"
        >
          {parsePersonTitles(form.titles).map((title) => (
            <li key={title} className="border border-line-strong px-2 py-1 text-xs text-cream/80">
              {title}
            </li>
          ))}
        </ul>
      ) : (
        <p id="people-titles-preview" className="text-xs text-muted">
          As conquistas aparecem aqui como etiquetas no cartão.
        </p>
      )}
      <KrajeeFileInput
        key={editingId ?? "new"}
        label="Foto"
        folder="people"
        value={photoKey}
        onChange={setPhotoKey}
        preview="portrait"
        optional
        hint="Recorte vertical 4:5 — o mesmo formato dos cartões no site."
      />
      <FieldLabel htmlFor="people-sort">Ordem</FieldLabel>
      <Input
        id="people-sort"
        type="number"
        min={0}
        step={1}
        inputMode="numeric"
        value={form.sortOrder}
        onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
        aria-describedby="people-sort-hint"
      />
      <FieldHint id="people-sort-hint">{ORDER_FIELD_HINT}</FieldHint>
      <label className="flex min-h-11 items-center gap-2 text-sm sm:pointer-fine:min-h-0">
        <input
          type="checkbox"
          name="publicationConsent"
          checked={form.publicationConsent}
          onChange={(e) => {
            const publicationConsent = e.target.checked;
            setFieldErrors((prev) => {
              const { publicationConsent: _c, ...rest } = prev;
              return rest;
            });
            setForm((f) => ({ ...f, publicationConsent }));
          }}
          aria-invalid={fieldErrors.publicationConsent ? true : undefined}
          aria-describedby={
            fieldErrors.publicationConsent
              ? "people-consent-err people-consent-hint"
              : "people-consent-hint"
          }
        />
        Autorização para publicação
      </label>
      <FieldError id="people-consent-err">{fieldErrors.publicationConsent}</FieldError>
      <FieldHint id="people-consent-hint">
        Obrigatória para publicar: só se mostram no site perfis de pessoas que autorizaram.
      </FieldHint>
      {form.publicationConsent && (
        <FieldHint id="people-consent-date-hint">
          {form.consentRecordedAt
            ? `Autorização registada a ${formatDate(form.consentRecordedAt)}.`
            : "A data de hoje fica registada com a autorização."}
        </FieldHint>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={form.published}
          onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))}
        />
        Publicado no site
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm sm:pointer-fine:min-h-0">
        <input
          type="checkbox"
          name="featuredOnHome"
          checked={form.featuredOnHome}
          onChange={(e) => {
            const featuredOnHome = e.target.checked;
            setFieldErrors((prev) => {
              const { featuredOnHome: _f, ...rest } = prev;
              return rest;
            });
            setForm((f) => ({ ...f, featuredOnHome }));
          }}
          aria-invalid={fieldErrors.featuredOnHome ? true : undefined}
          aria-describedby={
            fieldErrors.featuredOnHome
              ? "people-home-err people-home-hint"
              : "people-home-hint"
          }
        />
        Mostrar na página inicial
      </label>
      <FieldError id="people-home-err">{fieldErrors.featuredOnHome}</FieldError>
      <FieldHint id="people-home-hint">
        Todos os que marcares aparecem no carrossel da página inicial, pela ordem acima
        (treinadores primeiro, depois lutadores). Sem nenhuma escolha, a página inicial mostra
        os {featuredMax} primeiros publicados de cada função.
      </FieldHint>
    </>
  );
}
