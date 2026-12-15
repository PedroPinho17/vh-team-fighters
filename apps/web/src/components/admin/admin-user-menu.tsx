"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, LockKeyhole, LogOut, UserRound } from "lucide-react";
import { cn, mediaUrl } from "@/lib/utils";
import { roleLabel } from "@/lib/roles";
import { userInitials } from "@/lib/user-initials";

/** Anchor of the «Palavra-passe» section of the profile page. */
export const PROFILE_PASSWORD_ANCHOR = "palavra-passe";

export function UserAvatar({
  image,
  name,
  version,
  size,
}: {
  image?: string | null;
  name?: string | null;
  version?: string | number | Date | null;
  size: 34 | 44;
}) {
  const src = mediaUrl(image, version);
  const box = size === 44 ? "h-11 w-11 text-sm" : "h-[34px] w-[34px] text-xs";
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" className={cn(box, "shrink-0 rounded-full border border-line object-cover")} />
    );
  }
  return (
    <span
      aria-hidden
      data-testid="user-initials"
      className={cn(
        box,
        "flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#D91F26] to-[#8E1217] font-semibold tracking-wide text-white",
      )}
    >
      {userInitials(name)}
    </span>
  );
}

const ITEM =
  "flex h-[42px] w-full items-center gap-3 rounded-md px-3 text-left text-sm text-cream/85 outline-none transition-colors hover:bg-[#1E232E] hover:text-cream focus-visible:bg-[#1E232E] focus-visible:text-cream";

/**
 * Account menu at the top right of the backoffice: avatar, name and role on the button;
 * profile, password and «Terminar sessão» inside. Keyboard: Enter/Space opens, ↑/↓ move,
 * Esc closes and gives the focus back to the button.
 */
export function AdminUserMenu({
  name,
  email,
  role,
  image,
  version,
  profileHref,
  onSignOut,
}: {
  name: string;
  email?: string | null;
  role: string;
  image?: string | null;
  version?: string | number | Date | null;
  profileHref: string;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const pathname = usePathname();
  const roleText = roleLabel(role);

  function close(focusButton: boolean) {
    setOpen(false);
    if (focusButton) buttonRef.current?.focus();
  }

  // Navigating (a menu link, or the browser) closes the menu.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      items[(index + step + items.length) % items.length]?.focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      items[event.key === "Home" ? 0 : items.length - 1]?.focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Menu da conta: ${name}, ${roleText}`}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          "flex h-[46px] items-center gap-2.5 rounded-[10px] border bg-[#161A22] pl-1.5 pr-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:pr-3",
          open ? "border-[#3A4150]" : "border-[#2A303C] hover:border-[#3A4150]",
        )}
      >
        <UserAvatar image={image} name={name} version={version} size={34} />
        <span className="hidden min-w-0 md:block">
          <span className="block max-w-[180px] truncate text-sm font-bold leading-tight text-cream">{name}</span>
          <span className="block text-[11px] leading-tight text-[#9AA1AE]">{roleText}</span>
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            "hidden h-4 w-4 text-[#9AA1AE] transition-transform motion-reduce:transition-none md:block",
            open && "rotate-180",
          )}
        />
      </button>

      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="Conta"
          onKeyDown={onMenuKeyDown}
          className="absolute right-0 top-[calc(100%+8px)] z-40 w-[300px] max-w-[calc(100vw-2rem)] rounded-xl border border-[#2A303C] bg-[#161A22] p-2 shadow-2xl shadow-black/60"
        >
          <div className="flex items-center gap-3 px-2 pb-3 pt-2">
            <UserAvatar image={image} name={name} version={version} size={44} />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-cream">{name}</p>
              {email ? <p className="truncate text-xs text-[#9AA1AE]">{email}</p> : null}
              <span className="mt-1.5 inline-block rounded-full border border-accent/40 bg-accent-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent-bright">
                {roleText}
              </span>
            </div>
          </div>
          <div className="my-1 h-px bg-[#2A303C]" role="separator" />
          <Link href={profileHref} role="menuitem" tabIndex={-1} className={ITEM} onClick={() => setOpen(false)}>
            <UserRound className="h-4 w-4 text-[#9AA1AE]" aria-hidden />O meu perfil
          </Link>
          <Link
            href={`${profileHref}#${PROFILE_PASSWORD_ANCHOR}`}
            role="menuitem"
            tabIndex={-1}
            className={ITEM}
            onClick={() => setOpen(false)}
          >
            <LockKeyhole className="h-4 w-4 text-[#9AA1AE]" aria-hidden />
            Segurança e palavra-passe
          </Link>
          <div className="my-1 h-px bg-[#2A303C]" role="separator" />
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className={cn(ITEM, "text-[#F2555A] hover:bg-accent-soft hover:text-[#F2555A] focus-visible:bg-accent-soft focus-visible:text-[#F2555A]")}
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
          >
            <LogOut className="h-4 w-4" aria-hidden />
            Terminar sessão
          </button>
        </div>
      ) : null}
    </div>
  );
}
