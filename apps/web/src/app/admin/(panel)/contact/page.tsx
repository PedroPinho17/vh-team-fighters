"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractGoogleMapsEmbedSrc } from "@/lib/maps";
import { dayLabels } from "@/lib/utils";
import { AdminToast } from "@/components/admin/admin-toast";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useFormElementDirty, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { saveButtonState } from "@/lib/admin-feedback";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";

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
  const { toast, dismiss, saving, run } = useAdminSave();
  const [contact, setContact] = useState<Contact | null>(null);
  const [hours, setHours] = useState<OpeningHour[]>([]);
  const [formVersion, setFormVersion] = useState(0);
  const [mapEmbedError, setMapEmbedError] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const { dirty, onFormInput } = useFormElementDirty(
    formRef,
    hours,
    `${formVersion}:${contact ? "loaded" : "empty"}`,
  );
  useUnsavedChangesWarning(dirty, saving);
  const button = saveButtonState({ saving, dirty });

  useEffect(() => {
    if (!session) return;
    adminFetch<Contact>("/api/admin/contact")
      .then((c) => {
        setContact(c);
        setHours(normalizeHours(c?.openingHours));
      })
      .catch(console.error);
  }, [session]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving) return;
    const form = new FormData(e.currentTarget);
    const rawMap = String(form.get("mapEmbedUrl") || "").trim();
    let mapEmbedUrl: string | null = null;
    if (rawMap) {
      const extracted = extractGoogleMapsEmbedSrc(rawMap);
      if (!extracted) {
        setMapEmbedError(
          "URL inválida. Usa só o src do iframe (https://www.google.com/maps/embed…), ou deixa vazio para gerar a partir da morada.",
        );
        return;
      }
      mapEmbedUrl = extracted;
    }
    setMapEmbedError("");
    const payload = {
      address: String(form.get("address") || "") || undefined,
      phone: String(form.get("phone") || "") || undefined,
      email: String(form.get("email") || "") || undefined,
      instagramUrl: String(form.get("instagramUrl") || "") || undefined,
      facebookUrl: String(form.get("facebookUrl") || "") || undefined,
      youtubeUrl: String(form.get("youtubeUrl") || "") || undefined,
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
        // Remount with the stored values; the new DOM becomes the clean baseline.
        setFormVersion((v) => v + 1);
      },
      { tags: ADMIN_AREA_TAGS.contact },
    );
  }

  function updateHour(day: string, patch: Partial<OpeningHour>) {
    setHours((prev) => prev.map((h) => (h.day === day ? { ...h, ...patch } : h)));
  }

  if (!contact) return <p className="text-muted">A carregar...</p>;

  return (
    <>
      <form
        key={formVersion}
        ref={formRef}
        onSubmit={onSubmit}
        onInput={onFormInput}
        className="mx-auto max-w-2xl space-y-4"
      >
        <h1 className="font-display text-5xl">Contactos</h1>
        <p className="text-sm text-muted">
          Estes dados alimentam a página pública e o rodapé do site.
        </p>

        <div className="space-y-3 border border-line bg-panel p-5 text-cream">
          <Label>Morada</Label>
          <Input name="address" defaultValue={contact.address ?? ""} />
          <Label>Telefone</Label>
          <Input name="phone" defaultValue={contact.phone ?? ""} />
          <Label>Email</Label>
          <Input name="email" type="email" defaultValue={contact.email ?? ""} />
          <Label>Instagram URL</Label>
          <Input name="instagramUrl" defaultValue={contact.instagramUrl ?? ""} />
          <Label>Facebook URL</Label>
          <Input name="facebookUrl" defaultValue={contact.facebookUrl ?? ""} />
          <Label>YouTube URL</Label>
          <Input name="youtubeUrl" defaultValue={contact.youtubeUrl ?? ""} />
          <Label htmlFor="mapEmbedUrl">URL embed do mapa</Label>
          <p className="text-xs text-muted">
            Opcional. Só o URL do atributo <code className="text-cream/80">src</code> do iframe
            (Google Maps → Partilhar → Incorporar um mapa). Tem de começar por{" "}
            <code className="text-cream/80">https://www.google.com/maps/embed</code>. Se colares o
            iframe inteiro, extraímos o <code className="text-cream/80">src</code> automaticamente.
            Em branco, o mapa público é gerado a partir da morada (sem chave de API).
          </p>
          <Input
            id="mapEmbedUrl"
            name="mapEmbedUrl"
            defaultValue={contact.mapEmbedUrl ?? ""}
            placeholder="https://www.google.com/maps/embed?..."
            aria-invalid={mapEmbedError ? true : undefined}
            onChange={() => {
              if (mapEmbedError) setMapEmbedError("");
            }}
          />
          {mapEmbedError && <p className="text-sm text-red-300">{mapEmbedError}</p>}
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
                <Input
                  type="time"
                  value={h.open ?? ""}
                  disabled={!!h.closed}
                  onChange={(e) => updateHour(h.day, { open: e.target.value })}
                />
                <Input
                  type="time"
                  value={h.close ?? ""}
                  disabled={!!h.closed}
                  onChange={(e) => updateHour(h.day, { close: e.target.value })}
                />
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={!!h.closed}
                    onChange={(e) => updateHour(h.day, { closed: e.target.checked })}
                  />
                  Encerrado
                </label>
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
