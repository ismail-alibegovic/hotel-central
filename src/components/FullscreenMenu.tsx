"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { Dictionary } from "@/content/dictionary";
import type { ContactLinks } from "@/cms/hotelInfoMerge";
import { booking } from "@/content/hotel";
import { href, type Locale } from "@/lib/i18n";
import { nestNav, type NavNode } from "@/lib/navTree";
import { useReducedMotionSafe } from "@/lib/useReducedMotionSafe";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { Arrow } from "./ui";

const previews: Record<string, string> = {
  "/": "/images/3064.jpg",
  "/about": "/images/hc26-facade-entrance.jpg",
  "/rooms": "/images/p05.jpg",
  "/centralfitnessclub": "/images/hc26-gym.jpg",
  "/dayspa": "/images/hc26-dayspa-relax.jpg",
  "/about/cafe": "/images/hc26-cafe-corner.jpg",
  "/faq": "/images/hc26-reception.jpg",
  "/meetings-events": "/images/hc26-conference.jpg",
  "/location": "/images/hc26-street-view.jpg",
  "/contact": "/images/hc26-reception.jpg",
};

const ease = [0.76, 0, 0.24, 1] as const;

/** Big serif entry of the menu. */
const topClass =
  "font-display text-[min(9vw,6vh)] leading-[1.02] transition-[opacity,transform] duration-700 ease-[var(--ease-out)] group-hover:translate-x-3 md:text-[clamp(34px,6.4vh,76px)] md:leading-[0.92]";
/** Smaller, indented entry of a submenu. */
const subClass =
  "flex items-baseline gap-3 pl-6 font-display text-[min(6vw,4vh)] leading-[1.1] transition-[opacity,transform] duration-700 ease-[var(--ease-out)] group-hover:translate-x-3 md:pl-10 md:text-[clamp(22px,3.6vh,40px)]";

/**
 * A menu entry with a submenu (About → Central Café, FAQ). The entry itself stays a link to its own page; the round
 * button next to it opens the submenu.
 *  - Mouse: the submenu opens while the pointer is over the entry or its submenu; clicking the button keeps it open
 *    (or closes it again). Touch: tap the button.
 *  - Keyboard: Tab reaches the link, then the button; Enter / Space toggles it; ArrowDown opens the submenu and moves
 *    into it, ArrowUp / ArrowDown / Home / End move between entries, Escape closes the submenu first (a second Escape
 *    closes the whole menu).
 */
function NavGroup({
  item,
  number,
  current,
  locale,
  dict,
  onClose,
  onPreview,
}: {
  item: NavNode;
  number: string;
  current: string;
  locale: Locale;
  dict: Dictionary;
  onClose: () => void;
  onPreview: (href: string) => void;
}) {
  const reduce = useReducedMotionSafe();
  const [mode, setMode] = useState<"closed" | "hover" | "pinned">("closed");
  const open = mode !== "closed";
  const listId = `submenu-${item.href.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home"}`;
  const toggleRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const focusFirst = useRef(false);
  const ignoreHover = useRef(false); // after a click that closed the submenu, hovering must not reopen it until the pointer has left

  useEffect(() => {
    if (open && focusFirst.current) {
      focusFirst.current = false;
      listRef.current?.querySelector<HTMLElement>("a[href]")?.focus();
    }
  }, [open]);

  const childActive = item.children.some((c) => c.href === current);
  const parentActive = current === item.href;
  const entries = () => Array.from(listRef.current?.querySelectorAll<HTMLElement>("a[href]") ?? []);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const inList = Boolean(listRef.current?.contains(target));
    if (e.key === "Escape" && open) {
      e.stopPropagation(); // closes the submenu only
      e.nativeEvent.stopImmediatePropagation();
      ignoreHover.current = true;
      setMode("closed");
      toggleRef.current?.focus();
      return;
    }
    if (e.key === "ArrowDown" && !inList) {
      e.preventDefault();
      if (open) entries()[0]?.focus();
      else {
        focusFirst.current = true;
        setMode("pinned");
      }
      return;
    }
    if (inList && ["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      const list = entries();
      const at = list.indexOf(target.closest("a") as HTMLElement);
      if (e.key === "ArrowDown") list[Math.min(at + 1, list.length - 1)]?.focus();
      if (e.key === "End") list[list.length - 1]?.focus();
      if (e.key === "Home") list[0]?.focus();
      if (e.key === "ArrowUp") (at <= 0 ? toggleRef.current : list[at - 1])?.focus();
    }
  };

  return (
    <div
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse" && !ignoreHover.current) setMode((m) => (m === "closed" ? "hover" : m));
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "mouse") return;
        ignoreHover.current = false;
        setMode((m) => (m === "hover" ? "closed" : m));
      }}
      onKeyDown={onKeyDown}
    >
      <div className="flex items-center gap-4 md:gap-6">
        <Link
          href={href(locale, item.href)}
          onClick={onClose}
          onMouseEnter={() => onPreview(item.href)}
          onFocus={() => onPreview(item.href)}
          aria-current={parentActive ? "page" : undefined}
          className="group flex items-baseline gap-5 py-[0.6vh] md:gap-8 md:py-[0.4vh]"
        >
          <span className="label-sm hidden w-7 shrink-0 opacity-50 sm:inline">{number}</span>
          <span className={`${topClass} ${parentActive || childActive || open ? "opacity-100" : "opacity-70 group-hover:opacity-100"}`}>{item.label}</span>
        </Link>
        <button
          ref={toggleRef}
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={`${item.label}: ${dict.nav.submenu}`}
          onClick={() => {
            if (open) {
              ignoreHover.current = true;
              setMode("closed");
            } else {
              setMode("pinned");
            }
          }}
          className="group/toggle flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/40 transition-colors duration-500 hover:border-white hover:bg-white hover:text-deep focus-visible:border-white md:h-12 md:w-12"
        >
          <span aria-hidden className="relative block h-[11px] w-[11px]">
            <span className="absolute left-0 top-1/2 h-px w-full bg-current" />
            <span className={`absolute left-1/2 top-0 h-full w-px bg-current transition-transform duration-500 ${open ? "scale-y-0" : ""}`} />
          </span>
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ul
            ref={listRef}
            id={listId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={reduce ? { duration: 0 } : { duration: 0.6, ease }}
            className="overflow-hidden"
          >
            {item.children.map((c) => (
              <li key={c.href}>
                <Link
                  href={href(locale, c.href)}
                  onClick={onClose}
                  onMouseEnter={() => onPreview(c.href)}
                  onFocus={() => onPreview(c.href)}
                  aria-current={current === c.href ? "page" : undefined}
                  className="group block py-[0.5vh] md:py-[0.3vh]"
                >
                  <span className={`${subClass} ${current === c.href ? "opacity-100" : "opacity-70 group-hover:opacity-100"}`}>
                    <span aria-hidden className="inline-block h-px w-5 translate-y-[-0.3em] bg-current opacity-60" />
                    {c.label}
                  </span>
                </Link>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

export function FullscreenMenu({
  id,
  open,
  onClose,
  locale,
  dict,
  contact,
}: {
  id: string;
  open: boolean;
  onClose: () => void;
  locale: Locale;
  dict: Dictionary;
  contact: ContactLinks;
}) {
  const pathname = usePathname();
  const [hovered, setHovered] = useState<string>("/");
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    document.documentElement.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // an open submenu closes first, wherever the focus happens to be; a second Escape closes the whole menu
        const openToggle = document.querySelector<HTMLButtonElement>(`#${id} button[aria-expanded="true"]`);
        if (openToggle) {
          openToggle.click();
          openToggle.focus();
        } else onClose();
      }
      if (e.key === "Tab" && panelRef.current) {
        const f = document.querySelectorAll<HTMLElement>(
          `header button[aria-controls="${id}"], #${id} a[href], #${id} button`,
        );
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    const t = setTimeout(() => panelRef.current?.querySelector<HTMLElement>("a[href]")?.focus(), 450);
    return () => {
      document.documentElement.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      clearTimeout(t);
      prev?.focus?.();
    };
  }, [open, onClose, id]);

  const current = pathname?.replace(/^\/(en|bs)/, "") || "/";
  const nodes = nestNav(dict.nav.items);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          id={id}
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={dict.nav.menu}
          className="fixed inset-0 z-[60] overflow-y-auto bg-deep text-white"
          initial={{ clipPath: "inset(0% 0% 100% 0%)" }}
          animate={{ clipPath: "inset(0% 0% 0% 0%)" }}
          exit={{ clipPath: "inset(0% 0% 100% 0%)" }}
          transition={{ duration: 0.9, ease }}
        >
          <div className="grid min-h-full grid-cols-1 px-[var(--gutter)] pb-10 pt-[calc(var(--header-h)+20px)] md:pt-[calc(var(--header-h)+28px)] lg:grid-cols-[1.25fr_1fr] lg:gap-[5vw] lg:pb-12">
            <nav aria-label={dict.nav.menu} className="flex flex-col justify-center">
              <ol className="space-y-[0.6vh]">
                {nodes.map((item, i) => {
                  const number = String(i + 1).padStart(2, "0");
                  const reveal = {
                    initial: { y: "105%" },
                    animate: { y: "0%" },
                    exit: { y: "105%" },
                    transition: { duration: 0.9, ease, delay: 0.25 + i * 0.05 },
                  };
                  return (
                    <li key={item.href} className="overflow-hidden">
                      <motion.div {...reveal}>
                        {item.children.length ? (
                          <NavGroup item={item} number={number} current={current} locale={locale} dict={dict} onClose={onClose} onPreview={setHovered} />
                        ) : (
                          <Link
                            href={href(locale, item.href)}
                            onClick={onClose}
                            onMouseEnter={() => setHovered(item.href)}
                            onFocus={() => setHovered(item.href)}
                            aria-current={current === item.href ? "page" : undefined}
                            className="group flex items-baseline gap-5 py-[0.6vh] md:gap-8 md:py-[0.4vh]"
                          >
                            <span className="label-sm hidden w-7 shrink-0 opacity-50 sm:inline">{number}</span>
                            <span className={`${topClass} ${current === item.href ? "opacity-100" : "opacity-70 group-hover:opacity-100"}`}>{item.label}</span>
                          </Link>
                        )}
                      </motion.div>
                    </li>
                  );
                })}
              </ol>
            </nav>

            <motion.aside
              className="mt-14 flex flex-col justify-between gap-10 lg:mt-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.8, delay: 0.45 }}
            >
              <div className="relative hidden aspect-[4/5] max-h-[56vh] w-full overflow-hidden lg:block">
                <AnimatePresence mode="popLayout">
                  <motion.div
                    key={hovered}
                    className="absolute inset-0"
                    initial={{ opacity: 0, scale: 1.06 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <Image src={previews[hovered] ?? previews["/"]} alt="" fill sizes="40vw" className="grade object-cover" />
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="grid grid-cols-2 gap-8 border-t border-white/15 pt-6">
                <div className="label space-y-1">
                  <p className="opacity-50">{dict.footer.address}</p>
                  <p>{contact.street}</p>
                  <p>
                    {contact.postalCode} {contact.city}
                  </p>
                </div>
                <div className="label space-y-1">
                  <p className="opacity-50">{dict.footer.contact}</p>
                  <p>
                    <a href={contact.phone.href} className="link-line">
                      {contact.phone.display}
                    </a>
                  </p>
                  <p>
                    <a href={`mailto:${contact.email}`} className="link-line normal-case tracking-[0.06em]">
                      {contact.email}
                    </a>
                  </p>
                </div>
                <LanguageSwitcher locale={locale} label={dict.nav.language} />
                <a
                  href={booking.bookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pill pill-light justify-self-start"
                >
                  <span>{dict.nav.book}</span>
                  <Arrow />
                </a>
              </div>
            </motion.aside>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
