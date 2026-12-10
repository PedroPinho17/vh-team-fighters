"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TimeField } from "@/components/ui/time-field";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { extractGoogleMapsEmbedSrc } from "@/lib/maps";
import { dayLabels } from "@/lib/utils";
import { AdminToast } from "@/components/admin/admin-toast";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useAdminAutoRefresh } from "@/hooks/use-admin-auto-refresh";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { useFormElementDirty, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { saveButtonState } from "@/lib/admin-feedback";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { INVALID_PHONE_MESSAGE, isValidPhone, normalizePhone } from "@vh/shared";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";

type OpeningHour = {
  day: string;
  open?: string;
  close?: string;
  closed?: boolean;
};

type Contact = {
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
  youtubeUrl?: string | null;
  mapEmbedUrl?: string | null;
  openingHours?: OpeningHour[] | null;
};

const DAYS = Object.keys(dayLabels);

function normalizeHours(hours?: OpeningHour[] | null): OpeningHour[] {
  const byDay = new Map((hours ?? []).map((h) => [h.day, h]));
  return DAYS.map((day) => {
    const existing = byDay.get(day);
    return (
      existing ?? {
        day,
        open: "07:00",
        close: "22:00",
        closed: day === "SUNDAY",
      }
    );
  });
}

export default function AdminContactPage() {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const { toast, dismiss, saving, run } = useAdminSave();
  const [contact, setContact] = useState<Contact | null>(null);
  const [hours, setHours] = useState<OpeningHour[]>([]);
  const [formVersion, setFormVersion] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const { loading, runLoad } = useListLoading();
  const { dirty, onFormInput } = useFormElementDirty(
    formRef,
    hours,
    `${formVersion}:${contact ? "loaded" : "empty"}`,
  );
  useUnsavedChangesWarning(dirty, saving);
  const button = saveButtonState({ saving, dirty });

  const reloadContact = useCallback(async () => {
    await runLoad(async () => {
      const c = await adminFetch<Contact>("/api/admin/contact");
      setContact(c);
      setHours(normalizeHours(c?.openingHours));
      setFormVersion((v) => v + 1);
    });
  }, [runLoad]);

  useEffect(() => {
    if (!session) return;
    void reloadContact().catch(console.error);
  }, [userId, session, reloadContact]);

  useAdminAutoRefresh(() => {
    if (!dirty) void reloadContact().catch(console.error);
  });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving) return;
    setFieldErrors({});
    const formEl = e.currentTarget;
    const hourErrors: Record<string, string> = {};
    for (const h of hours) {
      if (h.closed) continue;
      if (h.open && h.close && h.open >= h.close) {
        hourErrors[`hours-${h.day}`] =
          "A hora de fecho tem de ser depois da hora de abertura.";
      }
    }
    if (Object.keys(hourErrors).length) {
      setFieldErrors(hourErrors);
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    if (!formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const form = new FormData(formEl);
    const rawMap = String(form.get("mapEmbedUrl") || "").trim();
    let mapEmbedUrl: string | null = null;
    if (rawMap) {
      const extracted = extractGoogleMapsEmbedSrc(rawMap);
      if (!extracted) {
        setFieldErrors({
          mapEmbedUrl:
            "Ligação do mapa inválida. Usa só a ligação de incorporação do Google Maps (https://www.google.com/maps/embed…), ou deixa vazio para gerar a partir da morada.",
        });
        requestAnimationFrame(() => focusFirstInvalidField(formEl));
        return;
      }
      mapEmbedUrl = extracted;
    }
    const rawPhone = normalizeTextInput(String(form.get("phone") || ""));
    if (rawPhone && !isValidPhone(rawPhone)) {
      setFieldErrors({ phone: INVALID_PHONE_MESSAGE });
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const payload = {
      address: normalizeTextInput(String(form.get("address") || "")) || undefined,
      phone: normalizePhone(rawPhone) ?? undefined,
      email: normalizeTextInput(String(form.get("email") || ""), "email") || undefined,
      instagramUrl: normalizeTextInput(String(form.get("instagramUrl") || "")) || undefined,
      facebookUrl: normalizeTextInput(String(form.get("facebookUrl") || "")) || undefined,
      youtubeUrl: normalizeTextInput(String(form.get("youtubeUrl") || "")) || undefined,
      mapEmbedUrl,
      openingHours: hours,
    };
    await run(
      async () => {
        const updated = await adminFetch<Contact>("/api/admin/contact", {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setContact(updated);
        setHours(normalizeHours(updated.openingHours));
        setFormVersion((v) => v + 1);
      },
      { tags: ADMIN_AREA_TAGS.contact },
    );
  }

  function updateHour(day: string, patch: Partial<OpeningHour>) {
    setHours((prev) =>
      prev.map((h) => {
        if (h.day !== day) return h;
        const next = { ...h, ...patch };
        if (patch.closed === true) {
          next.open = "";
          next.close = "";
        }
        return next;
      }),
    );
    setFieldErrors((prev) => {
      const { [`hours-${day}`]: _e, ...rest } = prev;
      return rest;
    });
  }

  function copyMondayToWeekdays() {
    const monday = hours.find((h) => h.day === "MONDAY");
    if (!monday) return;
    const weekdays = ["TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"];
    setHours((prev) =>
      prev.map((h) =>
        weekdays.includes(h.day)
          ? {
              ...h,
              open: monday.open ?? "",
              close: monday.close ?? "",
              closed: !!monday.closed,
            }
          : h,
      ),
    );
  }

  if (loading || !contact) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <TableSkeleton rows={8} cols={1} />
      </div>
    );
  }

  return (
    <>
      <form
        key={formVersion}
        ref={formRef}
        onSubmit={onSubmit}
        onInput={onFormInput}
        noValidate
        className="mx-auto max-w-2xl space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-4xl sm:text-5xl">Contactos</h1>
            <p className="mt-2 text-sm text-muted">
              Estes dados alimentam a página pública e o rodapé do site.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="border-line-strong text-cream"
            disabled={loading || saving}
            onClick={() => void reloadContact().catch(console.error)}
          >
            Atualizar
          </Button>
        </div>

        <div className="space-y-3 border border-line bg-panel p-5 text-cream">
          <FieldLabel htmlFor="contact-address">Morada do ginásio</FieldLabel>
          <Input id="contact-address" name="address" defaultValue={contact.address ?? ""} />
          <FieldLabel htmlFor="contact-phone">Telefone</FieldLabel>
          <Input
            id="contact-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            defaultValue={contact.phone ?? ""}
          />
          <FieldLabel htmlFor="contact-email">Email</FieldLabel>
          <Input
            id="contact-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            defaultValue={contact.email ?? ""}
          />
          <FieldLabel htmlFor="contact-instagram">Ligação do Instagram</FieldLabel>
          <Input
            id="contact-instagram"
            name="instagramUrl"
            type="url"
            defaultValue={contact.instagramUrl ?? ""}
          />
          <FieldLabel htmlFor="contact-facebook">Ligação do Facebook</FieldLabel>
          <Input
            id="contact-facebook"
            name="facebookUrl"
            type="url"
            defaultValue={contact.facebookUrl ?? ""}
          />
          <FieldLabel htmlFor="contact-youtube">Ligação do YouTube</FieldLabel>
          <Input
            id="contact-youtube"
            name="youtubeUrl"
            type="url"
            defaultValue={contact.youtubeUrl ?? ""}
          />
          <FieldLabel htmlFor="mapEmbedUrl">Código do mapa (incorporação)</FieldLabel>
          <p className="text-xs text-muted">
            Opcional. Cola a ligação de incorporação do Google Maps (Partilhar → Incorporar um
            mapa). Tem de começar por{" "}
            <code className="text-cream/80">https://www.google.com/maps/embed</code>. Se colares o
            código completo, extraímos a ligação automaticamente. Em branco, o mapa público é
            gerado a partir da morada.
          </p>
          <Input
            id="mapEmbedUrl"
            name="mapEmbedUrl"
            defaultValue={contact.mapEmbedUrl ?? ""}
            placeholder="https://www.google.com/maps/embed?..."
            aria-invalid={fieldErrors.mapEmbedUrl ? true : undefined}
            aria-describedby={fieldErrors.mapEmbedUrl ? "map-embed-err" : undefined}
            onChange={() => {
              if (fieldErrors.mapEmbedUrl) setFieldErrors((prev) => ({ ...prev, mapEmbedUrl: "" }));
            }}
          />
          <FieldError id="map-embed-err">{fieldErrors.mapEmbedUrl}</FieldError>
        </div>

        <div className="space-y-3 border border-line bg-panel p-5 text-cream">
          <h2 className="font-display text-2xl">Horário de abertura</h2>
          <ul className="space-y-3">
            {hours.map((h) => (
              <li
                key={h.day}
                className="grid gap-2 border-b border-line pb-3 sm:grid-cols-[110px_1fr_1fr_auto] sm:items-center"
              >
                <span className="font-semibold">{dayLabels[h.day] ?? h.day}</span>
                <TimeField
                  value={h.open ?? ""}
                  disabled={!!h.closed}
                  onChange={(hhmm) => updateHour(h.day, { open: hhmm })}
                  aria-label={`Abertura ${dayLabels[h.day] ?? h.day}`}
                  invalid={Boolean(fieldErrors[`hours-${h.day}`])}
                />
                <TimeField
                  value={h.close ?? ""}
                  disabled={!!h.closed}
                  onChange={(hhmm) => updateHour(h.day, { close: hhmm })}
                  aria-label={`Fecho ${dayLabels[h.day] ?? h.day}`}
                  invalid={Boolean(fieldErrors[`hours-${h.day}`])}
                />
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={!!h.closed}
                    onChange={(e) => updateHour(h.day, { closed: e.target.checked })}
                  />
                  Encerrado
                </label>
                {h.day === "MONDAY" ? (
                  <div className="sm:col-span-4">
                    <Button type="button" size="sm" variant="outline" onClick={copyMondayToWeekdays}>
                      Copiar para os outros dias úteis
                    </Button>
                  </div>
                ) : null}
                <FieldError id={`hours-${h.day}-err`}>{fieldErrors[`hours-${h.day}`]}</FieldError>
              </li>
            ))}
          </ul>
        </div>

        <Button type="submit" disabled={button.disabled}>
          {button.label}
        </Button>
      </form>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </>
  );
}