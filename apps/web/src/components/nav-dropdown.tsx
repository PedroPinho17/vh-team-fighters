"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ResolvedNavLink } from "@/lib/public-nav";
import { pathIsActive } from "@/lib/public-nav";

type Props = {
  id: string;
  label: string;
  items: ResolvedNavLink[];
  pathname: string;
  labelFor: (link: ResolvedNavLink) => string;
  /** Accessible name for the submenu list. */
  submenuLabel: string;
  active: boolean;
};

const HOVER_OPEN_MS = 120;
const HOVER_CLOSE_MS = 180;

export function NavDropdown({
  id,
  label,
  items,
  pathname,
  labelFor,
  submenuLabel,
  active,
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  function clearTimers() {
    if (openTimer.current) clearTimeout(openTimer.current);
    if (closeTimer.current) clearTimeout(closeTimer.current);
    openTimer.current = null;
    closeTimer.current = null;
  }

  function openMenu() {
    clearTimers();
    setOpen(true);
  }

  function closeMenu() {
    clearTimers();
    setOpen(false);
  }

  function scheduleOpen() {
    clearTimers();
    openTimer.current = setTimeout(() => setOpen(true), HOVER_OPEN_MS);
  }

  function scheduleClose() {
    clearTimers();
    closeTimer.current = setTimeout(() => setOpen(false), HOVER_CLOSE_MS);
  }

  useEffect(() => {
    return () => clearTimers();
  }, []);

  useEffect(() => {
    if (!open) return;
    function onPointer(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) {
        clearTimers();
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        clearTimers();
        setOpen(false);
        rootRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
      }
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function onButtonKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setOpen((v) => !v);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      openMenu();
      requestAnimationFrame(() => itemRefs.current[0]?.focus());
    }
  }

  function onItemKeyDown(e: React.KeyboardEvent<HTMLAnchorElement>, index: number) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = itemRefs.current[(index + 1) % items.length];
      next?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = itemRefs.current[(index - 1 + items.length) % items.length];
      prev?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      itemRefs.current[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      itemRefs.current[items.length - 1]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeMenu();
      rootRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    }
  }

  return (
    <div
      ref={rootRef}
      className="relative"
      onMouseEnter={scheduleOpen}
      onMouseLeave={scheduleClose}
    >
      <button
        type="button"
        id={`nav-${id}`}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onButtonKeyDown}
        className={cn(
          "relative inline-flex items-center gap-1 whitespace-nowrap py-2 text-xs font-medium uppercase tracking-[0.1em] text-cream/80 transition-colors hover:text-cream",
          (open || active) && "text-cream",
          active && "after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:bg-accent",
        )}
      >
        {label}
        <ChevronDown
          className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")}
          aria-hidden
        />
      </button>
      {open && (
        <ul
          id={listId}
          role="menu"
          aria-label={submenuLabel}
          className="absolute left-0 top-full z-50 mt-2 min-w-[12rem] border border-line bg-panel py-1 shadow-lg shadow-black/40"
        >
          {items.map((child, index) => {
            const childActive = pathIsActive(pathname, child.href);
            return (
              <li key={child.href} role="none">
                <Link
                  ref={(el) => {
                    itemRefs.current[index] = el;
                  }}
                  role="menuitem"
                  href={child.href}
                  tabIndex={-1}
                  aria-current={childActive ? "page" : undefined}
                  onKeyDown={(e) => onItemKeyDown(e, index)}
                  onClick={closeMenu}
                  className={cn(
                    "block px-4 py-2.5 text-xs font-medium uppercase tracking-[0.1em] text-cream/80 transition-colors hover:bg-white/5 hover:text-cream",
                    childActive && "bg-accent-soft text-cream",
                  )}
                >
                  {labelFor(child)}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
