"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { focusFirstInvalidField } from "@/lib/form-ux";
import { Textarea } from "@/components/ui/textarea";
import { can, isSuperAdmin, normalizeInstagram, normalizeWhatsapp } from "@vh/shared";
import { useDeeplStatus } from "@/hooks/use-deepl-status";
import { scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { normalizeRole } from "@/lib/roles";
import {
  HEADER_BRAND_LINE1_DEFAULT,
  HEADER_BRAND_LINE2_DEFAULT,
} from "@/lib/header-brand";
import { AdminToast } from "@/components/admin/admin-toast";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useFormElementDirty, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { saveButtonState } from "@/lib/admin-feedback";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import type { AdminSiteSettings as SiteSettings } from "@/lib/site-content";
import { siteLimit } from "@/lib/site-content";
import { SITE_LIMITS_COPY } from "@/components/admin/site-limits-card";
import { definicoesFieldErrors } from "@/lib/definicoes-fields";

export default function AdminDefinicoesPage() {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const canEditHeaderBrand = isSuperAdmin(role);
  // Same rule as «Email de envio»: the enrollment recipient is Super Admin only.
  const canEditEnrollmentNotify = isSuperAdmin(role);
  const canTranslate = can(role, "sistema.traducoes");
  const { deeplConfigured } = useDeeplStatus(canTranslate);
  const { toast, dismiss, saving, run, showError, showSuccess } = useAdminSave();
  const [translating, setTranslating] = useState(false);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [formVersion, setFormVersion] = useState(0);
  const [associationLatitude, setAssociationLatitude] = useState("");
  const [associationLongitude, setAssociationLongitude] = useState("");
  const [associationLogoKey, setAssociationLogoKey] = useState<string | null>(null);
  const [geocoding, setGeocoding] = useState(false);
  const [geocodeMessage, setGeocodeMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const { dirty, onFormInput } = useFormElementDirty(
    formRef,
    { associationLatitude, associationLongitude, associationLogoKey },
    `${formVersion}:${settings ? "loaded" : "empty"}`,
  );
  // Unsaved text in a translation tab counts as unsaved work too.
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  const button = saveButtonState({
    saving: saving || translating,
    dirty,
    idleLabel: "Guardar definições",
  });

  useEffect(() => {
    if (!session) return;
    adminFetch<SiteSettings | null>("/api/admin/site-settings")
      .then((row) => {
        setSettings(row);
        setAssociationLatitude(
          row?.associationLatitude != null && Number.isFinite(Number(row.associationLatitude))
            ? String(row.associationLatitude)
            : "",
        );
        setAssociationLongitude(
          row?.associationLongitude != null && Number.isFinite(Number(row.associationLongitude))
            ? String(row.associationLongitude)
            : "",
        );
        setAssociationLogoKey(row?.associationLogoKey ?? null);
      })
      .catch(console.error);
  }, [userId, session]);

  useEffect(() => {
    if (!settings) return;
    if (typeof window !== "undefined" && window.location.hash === "#traducoes") {
      scrollToTranslationsSection();
    }
  }, [settings]);

  function parseOptionalCoordinate(raw: string): number | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const value = Number(trimmed.replace(",", "."));
    return Number.isFinite(value) ? value : null;
  }

  function parseOptionalWorldTitlesCount(raw: FormDataEntryValue | null): number | null {
    const trimmed = String(raw ?? "").trim();
    if (!trimmed) return null;
    const value = Number(trimmed);
    return Number.isInteger(value) ? value : null;
  }

  function buildSettingsPayload(formEl: HTMLFormElement) {
    const form = new FormData(formEl);
    const payload: Record<string, unknown> = {
      clubName: String(form.get("clubName") || "").trim(),
      footerSlogan: String(form.get("footerSlogan") || "") || null,
      defaultSeoTitle: String(form.get("defaultSeoTitle") || "") || null,
      defaultSeoDescription: String(form.get("defaultSeoDescription") || "") || null,
      associationHours: String(form.get("associationHours") || "") || null,
      associationAddress: String(form.get("associationAddress") || "") || null,
      associationLatitude: parseOptionalCoordinate(associationLatitude),
      associationLongitude: parseOptionalCoordinate(associationLongitude),
      associationLogoKey,
      associationInstagram: normalizeInstagram(String(form.get("associationInstagram") || "")),
      associationWhatsapp: normalizeWhatsapp(String(form.get("associationWhatsapp") || "")),
      fightersWorldTitlesCount: parseOptionalWorldTitlesCount(form.get("fightersWorldTitlesCount")),
      fightersWorldTitlesLabel: String(form.get("fightersWorldTitlesLabel") || "").trim() || null,
      associationBarDaysBefore: Number(String(form.get("associationBarDaysBefore") ?? "").trim()),
      appShortName: String(form.get("appShortName") || "").trim() || null,
    };
    if (canEditEnrollmentNotify) {
      payload.enrollmentNotifyEmail =
        String(form.get("enrollmentNotifyEmail") || "").trim().toLowerCase() || null;
    }
    if (canEditHeaderBrand) {
      payload.headerBrandLine1 = String(form.get("headerBrandLine1") || "").trim();
      payload.headerBrandLine2 = String(form.get("headerBrandLine2") || "").trim();
    }
    return payload;
  }

  /** Inline pt-PT errors + focus on the first invalid field; true when all are valid. */
  function validateNewFields(formEl: HTMLFormElement): boolean {
    const errors = definicoesFieldErrors(new FormData(formEl));
    setFieldErrors(errors);
    const firstInvalid = Object.keys(errors).find((key) => errors[key]);
    if (!firstInvalid) return true;
    formEl.querySelector<HTMLInputElement>(`[name="${firstInvalid}"]`)?.focus();
    return false;
  }

  async function onGeocodeAddress() {
    if (geocoding || saving || translating) return;
    const address = String(
      (formRef.current?.elements.namedItem("associationAddress") as HTMLInputElement | null)
        ?.value ?? "",
    ).trim();
    if (address.length < 3) {
      setGeocodeMessage({
        tone: "error",
        text: "Escreve a morada da associação antes de obter as coordenadas.",
      });
      return;
    }
    setGeocoding(true);
    setGeocodeMessage(null);
    try {
      const result = await adminFetch<{ latitude: number; longitude: number }>(
        "/api/admin/geocode",
        {
          method: "POST",
          body: JSON.stringify({ address }),
        },
      );
      setAssociationLatitude(String(result.latitude));
      setAssociationLongitude(String(result.longitude));
      setGeocodeMessage({
        tone: "ok",
        text: "Coordenadas obtidas a partir da morada. Guarda as definições para aplicar.",
      });
    } catch (err) {
      setGeocodeMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Não foi possível obter as coordenadas.",
      });
    } finally {
      setGeocoding(false);
    }
  }

  async function onSaveAndTranslate() {
    if (!formRef.current || !dirty || saving || translating) return;
    const formEl = formRef.current;
    if (!validateNewFields(formEl)) return;
    if (!formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const payload = buildSettingsPayload(formEl);
    setTranslating(true);
    try {
      const outcome = await saveAndTranslate({
        entityType: "site_settings",
        save: async () => {
          const saved = await adminFetch<SiteSettings>("/api/admin/site-settings", {
            method: "PUT",
            body: JSON.stringify(payload),
          });
          setSettings(saved);
          setAssociationLatitude(
            saved.associationLatitude != null && Number.isFinite(Number(saved.associationLatitude))
              ? String(saved.associationLatitude)
              : "",
          );
          setAssociationLongitude(
            saved.associationLongitude != null &&
              Number.isFinite(Number(saved.associationLongitude))
              ? String(saved.associationLongitude)
              : "",
          );
          setAssociationLogoKey(saved.associationLogoKey ?? null);
          setGeocodeMessage(null);
          setFormVersion((v) => v + 1);
          return saved.id;
        },
      });
      showSuccess(outcome.message);
    } catch (err) {
      showError(err instanceof Error ? err.message : null);
    } finally {
      setTranslating(false);
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving || translating) return;
    const formEl = e.currentTarget;
    if (!validateNewFields(formEl)) return;
    if (!formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const payload = buildSettingsPayload(formEl);
    await run(
      async () => {
        const saved = await adminFetch<SiteSettings>("/api/admin/site-settings", {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setSettings(saved);
        setAssociationLatitude(
          saved.associationLatitude != null && Number.isFinite(Number(saved.associationLatitude))
            ? String(saved.associationLatitude)
            : "",
        );
        setAssociationLongitude(
          saved.associationLongitude != null && Number.isFinite(Number(saved.associationLongitude))
            ? String(saved.associationLongitude)
            : "",
        );
        setAssociationLogoKey(saved.associationLogoKey ?? null);
        setGeocodeMessage(null);
        setFormVersion((v) => v + 1);
      },
      { tags: ADMIN_AREA_TAGS.settings },
    );
  }

  if (!settings && session) {
    return <p className="text-muted">A carregar...</p>;
  }
  if (!settings) return null;

  return (
    <>
      {/* key: remount after a save so the inputs show the stored (normalised) values. */}
      <form
        key={formVersion}
        ref={formRef}
        onSubmit={onSubmit}
        onInput={onFormInput}
        noValidate
        className="mx-auto max-w-3xl space-y-8"
      >
        <div>
          <h1 className="font-display text-4xl sm:text-5xl">Definições do site</h1>
          <p className="mt-2 text-sm text-muted">
            Nome, motores de pesquisa e dados da associação usados em todo o site.
          </p>
        </div>

        <div className="border border-line bg-panel p-5 text-cream">
          <h2 className="font-semibold">Pagamentos</h2>
          <p className="mt-1 text-sm text-muted">
            Inscrição, grupos de preços por modalidade e verificação de mensalidades.
          </p>
          <Link
            href="/admin/definicoes/pagamentos"
            className="mt-3 inline-flex text-sm font-semibold text-accent-bright underline hover:text-cream"
          >
            Abrir definições de pagamentos
          </Link>
        </div>

        {canEditHeaderBrand ? (
          <div className="border border-line bg-panel p-5 text-cream" data-testid="smtp-settings-link">
            <h2 className="font-semibold">Email de envio</h2>
            <p className="mt-1 text-sm text-muted">
              Servidor SMTP de saída (só Super Administrador). Sem isto, a aplicação usa o SMTP do
              ambiente.
            </p>
            <Link
              href="/admin/definicoes/email-envio"
              className="mt-3 inline-flex text-sm font-semibold text-accent-bright underline hover:text-cream"
            >
              Abrir email de envio
            </Link>
          </div>
        ) : null}

        <div className="space-y-3 border border-line bg-panel p-5 text-cream">
          <h2 className="font-semibold">Geral e motores de pesquisa</h2>
          <FieldLabel htmlFor="settings-clubName" required>
            Nome do clube
          </FieldLabel>
          <Input
            id="settings-clubName"
            name="clubName"
            defaultValue={settings.clubName}
            required
            aria-invalid={fieldErrors.clubName ? true : undefined}
            aria-describedby={fieldErrors.clubName ? "settings-clubName-error" : undefined}
          />
          <FieldError id="settings-clubName-error">{fieldErrors.clubName}</FieldError>
          {canEditHeaderBrand ? (
            <div className="space-y-3 border-t border-line pt-3">
              <h3 className="text-sm font-semibold">Nome no cabeçalho</h3>
              <p className="text-xs text-muted">
                Duas linhas junto ao emblema no site público. Só um Super Administrador pode alterar
                estes campos.
              </p>
              <FieldLabel htmlFor="settings-headerBrandLine1">Nome no cabeçalho (linha 1)</FieldLabel>
              <Input
                id="settings-headerBrandLine1"
                name="headerBrandLine1"
                defaultValue={settings.headerBrandLine1 ?? HEADER_BRAND_LINE1_DEFAULT}
                maxLength={40}
                placeholder={HEADER_BRAND_LINE1_DEFAULT}
              />
              <FieldLabel htmlFor="settings-headerBrandLine2">Nome no cabeçalho (linha 2)</FieldLabel>
              <Input
                id="settings-headerBrandLine2"
                name="headerBrandLine2"
                defaultValue={settings.headerBrandLine2 ?? HEADER_BRAND_LINE2_DEFAULT}
                maxLength={40}
                placeholder={HEADER_BRAND_LINE2_DEFAULT}
              />
              <p className="-mt-1 text-xs text-muted">
                Deixa a linha 2 vazia para mostrar só a primeira linha, centrada junto ao emblema.
              </p>
            </div>
          ) : null}
          <FieldLabel htmlFor="settings-footerSlogan">Slogan (rodapé)</FieldLabel>
          <Input id="settings-footerSlogan" name="footerSlogan" defaultValue={settings.footerSlogan ?? ""} />
          <FieldLabel htmlFor="settings-defaultSeoTitle">Título para motores de pesquisa (predefinido)</FieldLabel>
          <Input
            id="settings-defaultSeoTitle"
            name="defaultSeoTitle"
            defaultValue={settings.defaultSeoTitle ?? ""}
          />
          <FieldLabel htmlFor="settings-defaultSeoDescription">Descrição para motores de pesquisa (predefinida)</FieldLabel>
          <Textarea
            id="settings-defaultSeoDescription"
            name="defaultSeoDescription"
            defaultValue={settings.defaultSeoDescription ?? ""}
            rows={3}
          />
          <FieldLabel htmlFor="settings-appShortName">{SITE_LIMITS_COPY.appShortName}</FieldLabel>
          <Input
            id="settings-appShortName"
            name="appShortName"
            defaultValue={settings.appShortName ?? ""}
            maxLength={12}
            placeholder="VHTF"
            aria-invalid={fieldErrors.appShortName ? true : undefined}
            aria-describedby={
              fieldErrors.appShortName
                ? "settings-appShortName-hint settings-appShortName-error"
                : "settings-appShortName-hint"
            }
          />
          <p id="settings-appShortName-hint" className="-mt-1 text-xs text-muted">
            {SITE_LIMITS_COPY.appShortNameHelp}
          </p>
          <FieldError id="settings-appShortName-error">{fieldErrors.appShortName}</FieldError>
        </div>

        {canEditEnrollmentNotify ? (
          <div className="space-y-3 border border-line bg-panel p-5 text-cream" data-testid="settings-notifications">
            <h2 className="font-semibold">{SITE_LIMITS_COPY.notificationsTitle}</h2>
            <p className="text-sm text-muted">{SITE_LIMITS_COPY.notificationsIntro}</p>
            <FieldLabel htmlFor="settings-enrollmentNotifyEmail">{SITE_LIMITS_COPY.enrollmentEmail}</FieldLabel>
            <Input
              id="settings-enrollmentNotifyEmail"
              name="enrollmentNotifyEmail"
              type="email"
              inputMode="email"
              autoComplete="email"
              maxLength={200}
              defaultValue={settings.enrollmentNotifyEmail ?? ""}
              placeholder="inscricoes@clube.pt"
              aria-invalid={fieldErrors.enrollmentNotifyEmail ? true : undefined}
              aria-describedby={
                fieldErrors.enrollmentNotifyEmail
                  ? "settings-enrollmentNotifyEmail-hint settings-enrollmentNotifyEmail-error"
                  : "settings-enrollmentNotifyEmail-hint"
              }
            />
            <p id="settings-enrollmentNotifyEmail-hint" className="-mt-1 text-xs text-muted">
              {SITE_LIMITS_COPY.enrollmentEmailHelp}
            </p>
            <FieldError id="settings-enrollmentNotifyEmail-error">
              {fieldErrors.enrollmentNotifyEmail}
            </FieldError>
            {settings.enrollmentNotifyReady === false ? (
              <div
                role="status"
                className="border border-red-300/60 p-3 text-sm text-red-300"
                data-testid="enrollment-notify-missing"
              >
                <p className="font-semibold">{SITE_LIMITS_COPY.enrollmentEmailMissing}</p>
                <p className="mt-1">{SITE_LIMITS_COPY.enrollmentEmailMissingHelp}</p>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="space-y-3 border border-line bg-panel p-5 text-cream">
          <h2 className="font-semibold">Associação</h2>
          <KrajeeFileInput
            label="Logótipo da associação"
            folder="branding"
            value={associationLogoKey}
            onChange={(key) => {
              setAssociationLogoKey(key);
              onFormInput();
            }}
            preview="square"
            optional
            hint="JPG, PNG, WebP ou AVIF, até 10 MB."
          />
          <FieldLabel htmlFor="settings-associationHours">Horário / notas</FieldLabel>
          <Textarea
            id="settings-associationHours"
            name="associationHours"
            defaultValue={settings.associationHours ?? ""}
            rows={2}
          />
          <FieldLabel htmlFor="settings-associationAddress">Morada da associação</FieldLabel>
          <Input
            id="settings-associationAddress"
            name="associationAddress"
            defaultValue={settings.associationAddress ?? ""}
            placeholder="Rua São Roque 214, 4525-099 Várzea/Canedo"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <FieldLabel htmlFor="settings-associationLatitude">Latitude</FieldLabel>
              <Input
                id="settings-associationLatitude"
                name="associationLatitude"
                inputMode="decimal"
                autoComplete="off"
                value={associationLatitude}
                onChange={(e) => {
                  setAssociationLatitude(e.target.value);
                  setGeocodeMessage(null);
                  onFormInput();
                }}
                placeholder="40.9927000"
                aria-invalid={fieldErrors.associationLatitude ? true : undefined}
                aria-describedby={
                  fieldErrors.associationLatitude
                    ? "settings-associationLatitude-error settings-association-coords-hint"
                    : "settings-association-coords-hint"
                }
              />
              <FieldError id="settings-associationLatitude-error">{fieldErrors.associationLatitude}</FieldError>
            </div>
            <div className="space-y-2">
              <FieldLabel htmlFor="settings-associationLongitude">Longitude</FieldLabel>
              <Input
                id="settings-associationLongitude"
                name="associationLongitude"
                inputMode="decimal"
                autoComplete="off"
                value={associationLongitude}
                onChange={(e) => {
                  setAssociationLongitude(e.target.value);
                  setGeocodeMessage(null);
                  onFormInput();
                }}
                placeholder="-8.4879000"
                aria-invalid={fieldErrors.associationLongitude ? true : undefined}
                aria-describedby={
                  fieldErrors.associationLongitude
                    ? "settings-associationLongitude-error settings-association-coords-hint"
                    : "settings-association-coords-hint"
                }
              />
              <FieldError id="settings-associationLongitude-error">{fieldErrors.associationLongitude}</FieldError>
            </div>
          </div>
          <p id="settings-association-coords-hint" className="-mt-1 text-xs text-muted">
            Coordenadas WGS84 do mapa da associação (latitude entre −90 e 90; longitude entre −180 e
            180). Deixa em branco para limpar.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              disabled={geocoding || saving || translating}
              aria-busy={geocoding}
              onClick={() => void onGeocodeAddress()}
            >
              {geocoding ? "A obter coordenadas…" : "Obter coordenadas da morada"}
            </Button>
            {geocodeMessage ? (
              <p
                role="status"
                className={
                  geocodeMessage.tone === "ok" ? "text-sm text-cream" : "text-sm text-red-300"
                }
              >
                {geocodeMessage.text}
              </p>
            ) : null}
          </div>
          <FieldLabel htmlFor="associationInstagram">Instagram da associação</FieldLabel>
          <Input
            id="associationInstagram"
            name="associationInstagram"
            defaultValue={settings.associationInstagram ?? ""}
            placeholder="@associacao_vhteamfighters"
          />
          <p className="-mt-1 text-xs text-muted">
            Escreve o @utilizador ou a ligação completa — é guardado como ligação do Instagram.
          </p>
          <FieldLabel htmlFor="settings-associationBarDaysBefore" required>
            {SITE_LIMITS_COPY.associationBarDays}
          </FieldLabel>
          <Input
            id="settings-associationBarDaysBefore"
            name="associationBarDaysBefore"
            type="number"
            inputMode="numeric"
            min={0}
            max={60}
            step={1}
            required
            defaultValue={String(siteLimit(settings, "associationBarDaysBefore"))}
            className="max-w-32"
            aria-invalid={fieldErrors.associationBarDaysBefore ? true : undefined}
            aria-describedby={
              fieldErrors.associationBarDaysBefore
                ? "settings-associationBarDaysBefore-hint settings-associationBarDaysBefore-error"
                : "settings-associationBarDaysBefore-hint"
            }
          />
          <p id="settings-associationBarDaysBefore-hint" className="-mt-1 text-xs text-muted">
            {SITE_LIMITS_COPY.associationBarDaysHelp}
          </p>
          <FieldError id="settings-associationBarDaysBefore-error">
            {fieldErrors.associationBarDaysBefore}
          </FieldError>
          <FieldLabel htmlFor="associationWhatsapp">WhatsApp da associação</FieldLabel>
          <Input
            id="associationWhatsapp"
            name="associationWhatsapp"
            defaultValue={settings.associationWhatsapp ?? ""}
            placeholder="+351 912 345 678"
            inputMode="tel"
          />
          <p className="-mt-1 text-xs text-muted">
            Número com indicativo do país (ex.: +351 912 345 678) ou ligação wa.me — é guardado como
            ligação https://wa.me/… usada no botão «Reservar no WhatsApp».
          </p>
        </div>

        <div className="space-y-3 border border-line bg-panel p-5 text-cream">
          <h2 className="font-semibold">Lutadores</h2>
          <p className="text-sm text-muted">
            Indicador de títulos mundiais no cabeçalho da página pública «Lutadores». Deixa a
            contagem em branco para esconder o segundo número; o rótulo vazio usa «títulos mundiais».
          </p>
          <FieldLabel htmlFor="settings-fightersWorldTitlesCount">
            Número de títulos mundiais
          </FieldLabel>
          <Input
            id="settings-fightersWorldTitlesCount"
            name="fightersWorldTitlesCount"
            type="number"
            inputMode="numeric"
            min={0}
            max={999}
            step={1}
            defaultValue={
              settings.fightersWorldTitlesCount != null ? String(settings.fightersWorldTitlesCount) : ""
            }
            placeholder="ex.: 12"
            aria-invalid={fieldErrors.fightersWorldTitlesCount ? true : undefined}
            aria-describedby={
              fieldErrors.fightersWorldTitlesCount
                ? "settings-fightersWorldTitlesCount-error settings-fightersWorldTitlesCount-hint"
                : "settings-fightersWorldTitlesCount-hint"
            }
            title="Introduz um número inteiro entre 0 e 999, ou deixa em branco."
          />
          <p id="settings-fightersWorldTitlesCount-hint" className="-mt-1 text-xs text-muted">
            Opcional, de 0 a 999. Em branco = não mostrar.
          </p>
          <FieldError id="settings-fightersWorldTitlesCount-error">
            {fieldErrors.fightersWorldTitlesCount}
          </FieldError>
          <FieldLabel htmlFor="settings-fightersWorldTitlesLabel">Rótulo do indicador</FieldLabel>
          <Input
            id="settings-fightersWorldTitlesLabel"
            name="fightersWorldTitlesLabel"
            defaultValue={settings.fightersWorldTitlesLabel ?? ""}
            maxLength={40}
            placeholder="títulos mundiais"
            aria-describedby="settings-fightersWorldTitlesLabel-hint"
          />
          <p id="settings-fightersWorldTitlesLabel-hint" className="-mt-1 text-xs text-muted">
            Máximo 40 caracteres. Traduzível abaixo em «Traduções».
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={button.disabled}>
            {button.label}
          </Button>
          {canTranslate && deeplConfigured ? (
            <Button
              type="button"
              variant="secondary"
              disabled={saving || translating || !dirty}
              onClick={() => void onSaveAndTranslate()}
            >
              Guardar e traduzir
            </Button>
          ) : null}
        </div>
      </form>
      <div className="mx-auto mt-8 max-w-3xl">
        <EntityTranslationsPanel
          entityType="site_settings"
          entityId={settings.id}
          disabled={dirty}
          onDirtyChange={setTranslationDirty}
          disabledReason={UNSAVED_PT_REASON}
          fields={[
            { field: "footerSlogan", label: "Slogan (rodapé)", ptValue: settings.footerSlogan ?? "" },
            { field: "defaultSeoTitle", label: "Título para motores de pesquisa (predefinido)", ptValue: settings.defaultSeoTitle ?? "" },
            {
              field: "defaultSeoDescription",
              label: "Descrição para motores de pesquisa (predefinida)",
              ptValue: settings.defaultSeoDescription ?? "",
            },
            {
              field: "fightersWorldTitlesLabel",
              label: "Rótulo do indicador (Lutadores)",
              ptValue: settings.fightersWorldTitlesLabel ?? "",
            },
          ]}
        />
      </div>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </>
  );
}
