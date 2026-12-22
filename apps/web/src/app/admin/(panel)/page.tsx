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
import { normalizeRole } from "@/lib/roles";
import { canAccessAdminHref } from "@/lib/admin-permission";
import {
  getPublicModules,
  PUBLIC_MODULE_DEFAULTS,
  type PublicModules,
} from "@/lib/modules";
import { useBrand } from "@/components/brand-provider";

const cards = [
  { href: "/admin/home", label: "Página inicial", desc: "Topo, logo e ícone do separador", icon: Home },
  {
    href: "/admin/definicoes",
    label: "Definições",
    desc: "Nome, pesquisa, menu e associação",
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
  { href: "/admin/people", label: "Lutadores / Treinadores", desc: "Equipa e biografias", icon: Users },
  { href: "/admin/schedule", label: "Horários", desc: "Treinos semanais", icon: CalendarDays },
  { href: "/admin/events", label: "Eventos", desc: "Combates e datas", icon: FileText },
  { href: "/admin/posts", label: "Notícias", desc: "Publicações", icon: Newspaper },
  { href: "/admin/gallery", label: "Galeria", desc: "Fotos", icon: Images },
  {
    href: "/admin/faq",
    label: "Perguntas frequentes",
    desc: "Dúvidas comuns",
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
    label: "Pedidos de inscrição",
    desc: "Recebidos pelo site",
    icon: Inbox,
  },
  {
    href: "/admin/security",
    label: "Segurança",
    desc: "Chaves de acesso",
    icon: Lock,
  },
  {
    href: "/admin/modulos",
    label: "Módulos",
    desc: "Funcionalidades",
    icon: SlidersHorizontal,
  },
];

export default function AdminDashboardPage() {
  const brand = useBrand();
  const { data: session } = authClient.useSession();
  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const [modules, setModules] = useState<PublicModules>(PUBLIC_MODULE_DEFAULTS);

  useEffect(() => {
    getPublicModules()
      .then(setModules)
      .catch(() => setModules(PUBLIC_MODULE_DEFAULTS));
  }, []);

  const visible = cards.filter((c) => {
    if (!canAccessAdminHref(role, c.href)) return false;
    if (c.moduleKey && !modules[c.moduleKey]) return false;
    return true;
  });

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-display text-4xl tracking-wide sm:text-5xl md:text-6xl">Painel</h1>
      <p className="mt-2 max-w-xl text-muted">
        Gere o conteúdo do site {brand.clubName} sem mexer em código.
        {session?.user.email ? ` · ${session.user.email}` : ""}
      </p>
      <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.href}
              href={c.href}
              className="group rounded-lg border border-line bg-panel p-5 transition hover:border-accent hover:bg-panel-2"
            >
              <Icon className="h-5 w-5 text-accent-bright" />
              <p className="mt-4 font-semibold text-cream group-hover:text-white">{c.label}</p>
              <p className="mt-1 text-sm text-muted">{c.desc}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
