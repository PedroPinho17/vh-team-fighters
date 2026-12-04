"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { isSafeHref, normalizeInstagram, normalizeWhatsapp } from "@vh/shared";
import { AdminToast } from "@/components/admin/admin-toast";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useFormElementDirty, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { saveButtonState } from "@/lib/admin-feedback";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import type { NavLink, SiteSettings } from "@/lib/site-content";

export default function AdminDefinicoesPage() {
  const { data: session } = authClient.useSession();
  const { toast, dismiss, showError, saving, run } = useAdminSave();
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [navLinks, setNavLinks] = useState<NavLink[]>([]);
  const [formVersion, setFormVersion] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const { dirty, onFormInput } = useFormElementDirty(
    formRef,
    navLinks,
    `${formVersion}:${settings ? "loaded" : "empty"}`,
  );
  useUnsavedChangesWarning(dirty, saving);
  const button = saveButtonState({ saving, dirty, idleLabel: "Guardar definições" });

  useEffect(() => {
    if (!session) return;
    adminFetch<SiteSettings | null>("/api/admin/site-settings")
      .then((s) => {
        setSettings(s);
        setNavLinks(s?.navigationLinks?.length ? [...s.navigationLinks] : []);
      })
      .catch(console.error);
  }, [session]);

  function updateLink(index: number, patch: Partial<NavLink>) {
    setNavLinks((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  }

  function addLink() {
    setNavLinks((prev) => [...prev, { href: "/", label: "Novo" }]);
  }

  function removeLink(index: number) {
    setNavLinks((prev) => prev.filter((_, i) => i !== index));
  }

  function moveLink(index: number, dir: -1 | 1) {
    setNavLinks((prev) => {
      const next = [...prev];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving) return;
    const form = new FormData(e.currentTarget);
    const links = navLinks
      .map((l) => ({ href: l.href.trim(), label: l.label.trim() }))
      .filter((l) => l.href && l.label);
    const badLink = links.find((l) => !isSafeHref(l.href));
    if (badLink) {
      showError(
        `Link inválido em «${badLink.label}»: usa um caminho do site (ex.: /eventos) ou um URL https://.`,
      );
      return;
    }
    const payload = {
      clubName: String(form.get("clubName") || "").trim(),
      footerSlogan: String(form.get("footerSlogan") || "") || null,
      defaultSeoTitle: String(form.get("defaultSeoTitle") || "") || null,
      defaultSeoDescription: String(form.get("defaultSeoDescription") || "") || null,
      navigationLinks: links,
      associationHours: String(form.get("associationHours") || "") || null,
      associationAddress: String(form.get("associationAddress") || "") || null,
      // The API stores full URLs: "@handle" → instagram.com URL, phone → wa.me link.
      associationInstagram: normalizeInstagram(String(form.get("associationInstagram") || "")),
      associationWhatsapp: normalizeWhatsapp(String(form.get("associationWhatsapp") || "")),
    };
    await run(
      async () => {
        const saved = await adminFetch<SiteSettings>("/api/admin/site-settings", {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setSettings(saved);
        setNavLinks(saved.navigationLinks ?? []);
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
        className="mx-auto max-w-3xl space-y-8"
      >
        <div>
          <h1 className="font-display text-5xl">Definições do site</h1>
          <p className="mt-2 text-sm text-muted">
            Nome, SEO, navegação e dados da associação usados em todo o site.
          </p>
        </div>

        <div className="space-y-3 border border-line bg-panel p-5 text-cream">
          <h2 className="font-semibold">Geral e SEO</h2>
          <Label>Nome do clube</Label>
          <Input name="clubName" defaultValue={settings.clubName} required />
          <Label>Slogan (rodapé)</Label>
          <Input name="footerSlogan" defaultValue={settings.footerSlogan ?? ""} />
          <Label>Título SEO predefinido</Label>
          <Input name="defaultSeoTitle" defaultValue={settings.defaultSeoTitle ?? ""} />
          <Label>Descrição SEO predefinida</Label>
          <Textarea
            name="defaultSeoDescription"
            defaultValue={settings.defaultSeoDescription ?? ""}
            rows={3}
          />
        </div>

        <div className="space-y-3 border border-line bg-panel p-5 text-cream">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Links de navegação</h2>
            <Button type="button" variant="outline" size="sm" onClick={addLink}>
              Adicionar
            </Button>
          </div>
          <p className="text-xs text-muted">
            A ordem aqui define o menu. Links de módulos desactivados são ocultados no site.
          </p>
          <ul className="space-y-2">
            {navLinks.map((link, index) => (
              <li key={`${link.href}-${index}`} className="flex flex-wrap items-end gap-2">
                <div className="min-w-[8rem] flex-1">
                  <Label>Etiqueta</Label>
                  <Input
                    value={link.label}
                    onChange={(e) => updateLink(index, { label: e.target.value })}
                  />
                </div>
                <div className="min-w-[10rem] flex-1">
                  <Label>URL</Label>
                  <Input
                    value={link.href}
                    onChange={(e) => updateLink(index, { href: e.target.value })}
                  />
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => moveLink(index, -1)}>
                  ↑
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => moveLink(index, 1)}>
                  ↓
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => removeLink(index)}
                >
                  Remover
                </Button>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3 border border-line bg-panel p-5 text-cream">
          <h2 className="font-semibold">Associação</h2>
          <Label>Horário / notas</Label>
          <Textarea
            name="associationHours"
            defaultValue={settings.associationHours ?? ""}
            rows={2}
          />
          <Label>Morada</Label>
          <Input
            name="associationAddress"
            defaultValue={settings.associationAddress ?? ""}
            placeholder="Rua São Roque 214, 4525-099 Várzea/Canedo"
          />
          <Label htmlFor="associationInstagram">Instagram da associação</Label>
          <Input
            id="associationInstagram"
            name="associationInstagram"
            defaultValue={settings.associationInstagram ?? ""}
            placeholder="@associacao_vhteamfighters"
          />
          <p className="-mt-1 text-xs text-muted">
            Escreve o @utilizador ou o link completo — é guardado como link do Instagram.
          </p>
          <Label htmlFor="associationWhatsapp">WhatsApp da associação</Label>
          <Input
            id="associationWhatsapp"
            name="associationWhatsapp"
            defaultValue={settings.associationWhatsapp ?? ""}
            placeholder="+351 912 345 678"
            inputMode="tel"
          />
          <p className="-mt-1 text-xs text-muted">
            Número com indicativo do país (ex.: +351 912 345 678) ou link wa.me — é guardado como
            link https://wa.me/… usado no botão «Reservar no WhatsApp».
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={button.disabled}>
            {button.label}
          </Button>
        </div>
      </form>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </>
  );
}
