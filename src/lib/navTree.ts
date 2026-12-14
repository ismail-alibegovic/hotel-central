/**
 * The menu is one flat list (built-in dictionary, or the Navigation screen in the CMS). Some entries are shown as a
 * submenu under another entry (CH-058 / CH-059: Central Café and FAQ under About). Which entry belongs under which is
 * decided here from the page addresses, so renaming, reordering or hiding entries in the CMS keeps working and a
 * saved menu needs no new fields:
 *
 *  1. NAV_PARENTS names pages that are listed under a section although their address is not below it (/faq → About).
 *  2. Otherwise a page below a listed section address (/about/cafe below /about) is listed under that section.
 *
 * The section entry itself stays a normal link to its own page.
 */
export const NAV_PARENTS: Readonly<Record<string, string>> = {
  "/about/cafe": "/about",
  "/faq": "/about",
};

type Item = { href: string; label: string };
export type NavNode<T extends Item = Item> = T & { children: T[] };

const basePath = (href: string) => href.split("#")[0] || "/";

function directParent(href: string): string | undefined {
  const mapped = NAV_PARENTS[basePath(href)];
  if (mapped) return mapped;
  const seg = basePath(href).split("/").filter(Boolean);
  return seg.length >= 2 ? `/${seg.slice(0, -1).join("/")}` : undefined;
}

/** Top-level entries in menu order, each with the entries listed under it (in menu order). */
export function nestNav<T extends Item>(items: T[]): NavNode<T>[] {
  // A menu that already says what belongs under what (WordPress → Menus) is shown as it is.
  if (items.some((i) => "children" in i)) return items.map((i) => ({ ...i, children: (i as { children?: T[] }).children ?? [] }));
  const present = new Set(items.map((i) => i.href));
  // The section an entry is listed under: it must be in the menu, must not be the entry itself and must not itself be
  // listed under another section (the menu has two levels at most; anything deeper stays top-level).
  const sectionOf = (href: string): string | undefined => {
    const p = directParent(href);
    if (!p || p === href || !present.has(p)) return undefined;
    const pp = directParent(p);
    return pp && pp !== p && present.has(pp) ? undefined : p;
  };
  const top: NavNode<T>[] = [];
  const byHref = new Map<string, NavNode<T>>();
  for (const i of items) {
    if (sectionOf(i.href)) continue;
    const node = { ...i, children: [] as T[] };
    top.push(node);
    byHref.set(i.href, node);
  }
  for (const i of items) {
    const p = sectionOf(i.href);
    if (p) byHref.get(p)?.children.push(i);
  }
  return top;
}

/** Entries the built-in menu lists under a section that a saved menu does not mention at all (not even hidden) are added back. */
export function withMissingChildren<T extends Item>(saved: T[], knownPaths: Set<string>, builtin: T[]): T[] {
  const out = [...saved];
  for (const b of builtin) {
    const parent = NAV_PARENTS[basePath(b.href)];
    if (!parent || knownPaths.has(b.href)) continue;
    const parentAt = out.findIndex((i) => i.href === parent);
    if (parentAt < 0) continue;
    let at = parentAt;
    out.forEach((i, n) => {
      if (n > parentAt && directParent(i.href) === parent) at = n;
    });
    out.splice(at + 1, 0, b);
  }
  return out;
}
