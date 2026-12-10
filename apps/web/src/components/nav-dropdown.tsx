"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { NavAnchor } from "@/components/nav-anchor";
import { linkIsActive } from "@/lib/nav-api";
import {
  DISCLOSURE_CLOSED,
  disclosureTransition,
  focusLeftRoot,
  isHoverPointer,
  type DisclosureEvent,
  type DisclosureState,
} from "@/lib/nav-disclosure";

/** What the dropdown needs from a link; both the built-in and the API menu satisfy it. */
export type DropdownLink = { href: string; openInNewTab?: boolean };

type Props<T extends DropdownLink> = {
  id: string;
  label: string;
  items: T[];
  pathname: string;
  labelFor: (link: T) => string;
  /** Accessible name for the list of links. */
  submenuLabel: string;
  active: boolean;
};

const HOVER_OPEN_MS = 120;
const HOVER_CLOSE_MS = 180;

type ListProps<T extends DropdownLink> = {
  id: string;
  items: T[];
  pathname: string;
  labelFor: (link: T) => string;
  submenuLabel: string;
  onLinkClick?: () => void;
};

/** The open list: plain links, all in the Tab order (disclosure pattern, not role=menu). */
export function NavDropdownList<T extends DropdownLink>({
  id,
  items,
  pathname,
  labelFor,
  submenuLabel,
  onLinkClick,
}: ListProps<T>) {
  return (
    <ul
      id={id}
      aria-label={submenuLabel}
      className="absolute left-0 top-full z-50 mt-2 min-w-[14rem] rounded-xl border border-line-strong bg-panel p-2 shadow-xl shadow-black/50"
    >
      {items.map((child, index) => {
        const childActive = linkIsActive(pathname, child.href);
        return (
          <li key={`${child.href}-${index}`}>
            <NavAnchor
              href={child.href}
              openInNewTab={child.openInNewTab}
              aria-current={childActive ? "page" : undefined}
              onClick={onLinkClick}
              className={cn(
                "flex min-h-11 items-center rounded-lg px-3 text-xs font-medium uppercase tracking-[0.1em] text-cream/80 transition-colors hover:bg-panel-2 hover:text-cream",
                childActive && "bg-panel-2 text-cream",
              )}
            >
              {labelFor(child)}
            </NavAnchor>
          </li>
        );
      })}
    </ul>
  );
}

export function NavDropdown<T extends DropdownLink>({
  id,
  label,
  items,
  pathname,
  labelFor,
  submenuLabel,
  active,
}: Props<T>) {
  const [state, setState] = useState<DisclosureState>(DISCLOSURE_CLOSED);
  const stateRef = useRef(state);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { open } = state;

  function clearTimer() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }

  function send(event: DisclosureEvent, opts: { focusInside?: boolean } = {}) {
    const next = disclosureTransition(stateRef.current, event);
    stateRef.current = next.state;
    setState(next.state);
    if (next.focusButton && opts.focusInside !== false) buttonRef.current?.focus();
    if (next.focusFirstLink) {
      // The list mounts on the next render.
      requestAnimationFrame(() => rootRef.current?.querySelector<HTMLAnchorElement>("ul a")?.focus());
    }
  }

  function schedule(event: DisclosureEvent, delay: number) {
    clearTimer();
    timer.current = setTimeout(() => send(event), delay);
  }

  useEffect(() => clearTimer, []);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) {
        clearTimer();
        send("outside");
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.preventDefault();
      clearTimer();
      // Return focus to the button only when focus was inside; hover-opened menus keep it where it is.
      send("escape", { focusInside: Boolean(rootRef.current?.contains(document.activeElement)) });
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative"
      onPointerEnter={(e) => {
        if (isHoverPointer(e.pointerType)) schedule("hover-open", HOVER_OPEN_MS);
      }}
      onPointerLeave={(e) => {
        if (isHoverPointer(e.pointerType)) schedule("hover-close", HOVER_CLOSE_MS);
      }}
      onBlur={(e) => {
        if (focusLeftRoot(rootRef.current, e.relatedTarget)) {
          clearTimer();
          send("focus-out");
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        id={`nav-${id}`}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => {
          clearTimer();
          send("click");
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            clearTimer();
            send("arrow-down");
          }
        }}
        className={cn(
          "relative inline-flex min-h-11 items-center gap-1 rounded-lg px-2.5 whitespace-nowrap text-[11px] font-medium uppercase tracking-[0.06em] text-cream/80 transition-colors hover:text-cream min-[1280px]:text-xs min-[1280px]:tracking-[0.08em]",
          open && "bg-panel text-cream",
          !open && active && "text-cream",
          !open &&
            active &&
            "after:absolute after:inset-x-2.5 after:bottom-1 after:h-0.5 after:bg-accent",
        )}
      >
        {label}
        <ChevronDown
          className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")}
          aria-hidden
        />
      </button>
      {open && (
        <NavDropdownList
          id={listId}
          items={items}
          pathname={pathname}
          labelFor={labelFor}
          submenuLabel={submenuLabel}
          onLinkClick={() => {
            clearTimer();
            send("link-click");
          }}
        />
      )}
    </div>
  );
}
