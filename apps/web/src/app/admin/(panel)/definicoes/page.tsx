"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { NavLink, SiteSettings } from "@/lib/site-content";

export default function AdminDefinicoesPage() {
  const { data: session } = authClient.useSession();
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [navLinks, setNavLinks] = useState<NavLink[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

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
    setBusy(true);
    setMsg("");
    const form = new FormData(e.currentTarget);
    const payload = {
      clubName: String(form.get("clubName") || "").trim(),
      footerSlogan: String(form.get("footerSlogan") || "") || null,
      defaultSeoTitle: String(form.get("defaultSeoTitle") || "") || null,
      defaultSeoDescription: String(form.get("defaultSeoDescription") || "") || null,
      navigationLinks: navLinks.filter((l) => l.href && l.label),
      associationHours: String(form.get("associationHours") || "") || null,
      associationAddress: String(form.get("associationAddress") || "") || null,
      associationInstagram: String(form.get("associationInstagram") || "") || null,
      associationWhatsapp: String(form.get("associationWhatsapp") || "") || null,
    };
    try {
      const saved = await adminFetch<SiteSettings>("/api/admin/site-settings", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      setSettings(saved);
      setNavLinks(saved.navigationLinks ?? []);
      setMsg("Guardado.");
    } catch (err) {
      setMsg(err instanceof Error ? `Erro: ${err.message}` : "Erro ao guardar.");
    } finally {
      setBusy(false);
    }
  }

  if (!settings && session) {
    return <p className="text-cream/60">A carregar...</p>;
  }
  if (!settings) return null;

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="font-display text-5xl">Definições do site</h1>
        <p className="mt-2 text-sm text-cream/50">
          Nome, SEO, navegação e dados da associação usados em todo o site.
        </p>
      </div>

      <div className="space-y-3 border border-white/10 bg-white p-5 text-ink">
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

      <div className="space-y-3 border border-white/10 bg-white p-5 text-ink">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Links de navegação</h2>
          <Button type="button" variant="outline" size="sm" onClick={addLink}>
            Adicionar
          </Button>
        </div>
        <p className="text-xs text-ink/50">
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

      <div className="space-y-3 border border-white/10 bg-white p-5 text-ink">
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
        <Label>Instagram (URL ou @)</Label>
        <Input
          name="associationInstagram"
          defaultValue={settings.associationInstagram ?? ""}
          placeholder="https://www.instagram.com/associacao_vhteamfighters"
        />
        <Label>WhatsApp (número com indicativo, ex. 3519…)</Label>
        <Input
          name="associationWhatsapp"
          defaultValue={settings.associationWhatsapp ?? ""}
          placeholder="3519XXXXXXXX"
        />
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={busy}>
          {busy ? "A guardar..." : "Guardar definições"}
        </Button>
        {msg && <p className="text-sm text-cream/70">{msg}</p>}
      </div>
    </form>
  );
}
