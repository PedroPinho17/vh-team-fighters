"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Building2,
  CalendarDays,
  CircleHelp,
  Contact,
  Dumbbell,
  FileText,
  Files,
  Handshake,
  Images,
  Lock,
  Newspaper,
  Users,
  Home,
  Inbox,
  Settings2,
  SlidersHorizontal,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { isAdminOrAbove, isSuperAdmin, normalizeRole } from "@/lib/roles";
import {
  getPublicModules,
  PUBLIC_MODULE_DEFAULTS,
  type PublicModules,
} from "@/lib/modules";

const cards = [
  { href: "/admin/home", label: "Página inicial", desc: "Hero, logo e favicon", icon: Home },
  {
    href: "/admin/definicoes",
    label: "Definições",
    desc: "Nome, SEO, menu e associação",
    icon: Settings2,
  },
  {
    href: "/admin/paginas",
    label: "Páginas",
    desc: "Textos editoriais do site",
    icon: Files,
  },
  {
    href: "/admin/modalidades",
    label: "Modalidades",
    desc: "Boxe, kickboxing e mais",
    icon: Dumbbell,
  },
  { href: "/admin/people", label: "Lutadores / Coaches", desc: "Equipa e bios", icon: Users },
  { href: "/admin/schedule", label: "Horários", desc: "Treinos semanais", icon: CalendarDays },
  { href: "/admin/events", label: "Eventos", desc: "Combates e datas", icon: FileText },
  { href: "/admin/posts", label: "Notícias", desc: "Publicações", icon: Newspaper },
  { href: "/admin/gallery", label: "Galeria", desc: "Fotos", icon: Images },
  {
    href: "/admin/faq",
    label: "FAQ",
    desc: "Perguntas frequentes",
    icon: CircleHelp,
    moduleKey: "faq" as const,
  },
  {
    href: "/admin/associacao",
    label: "Associação",
    desc: "Noites, ementas e actividades",
    icon: Building2,
    moduleKey: "association" as const,
  },
  {
    href: "/admin/patrocinadores",
    label: "Patrocinadores",
    desc: "Parceiros e logótipos",
    icon: Handshake,
    moduleKey: "sponsors" as const,
  },
  { href: "/admin/contact", label: "Contactos", desc: "Morada e redes", icon: Contact },
  {
    href: "/admin/enrollments",
    label: "Inscrições",
    desc: "Pedidos recebidos",
    icon: Inbox,
    adminOnly: true,
  },
  {
    href: "/admin/security",
    label: "Segurança",
    desc: "Passkeys / WebAuthn",
    icon: Lock,
    adminOnly: true,
  },
  {
    href: "/admin/modulos",
    label: "Módulos",
    desc: "Feature flags do sistema",
    icon: SlidersHorizontal,
    superAdminOnly: true,
  },
];

export default function AdminDashboardPage() {
  const { data: session } = authClient.useSession();
  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const [modules, setModules] = useState<PublicModules>(PUBLIC_MODULE_DEFAULTS);

  useEffect(() => {
    getPublicModules()
      .then(setModules)
      .catch(() => setModules(PUBLIC_MODULE_DEFAULTS));
  }, []);

  const visible = cards.filter((c) => {
    if (c.superAdminOnly) return isSuperAdmin(role);
    if (c.adminOnly) return isAdminOrAbove(role);
    if (c.moduleKey && !modules[c.moduleKey]) return false;
    return true;
  });

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-display text-5xl tracking-wide md:text-6xl">Painel</h1>
      <p className="mt-2 max-w-xl text-cream/60">
        Gere o conteúdo do site VH Team Fighters sem mexer em código.
        {session?.user.email ? ` · ${session.user.email}` : ""}
      </p>
      <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.href}
              href={c.href}
              className="group rounded-lg border border-white/10 bg-[#171b21] p-5 transition hover:border-accent hover:bg-[#1c222a]"
            >
              <Icon className="h-5 w-5 text-accent" />
              <p className="mt-4 font-semibold text-cream group-hover:text-white">{c.label}</p>
              <p className="mt-1 text-sm text-cream/45">{c.desc}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
