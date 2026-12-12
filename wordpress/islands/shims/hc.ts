/** What the WordPress theme prints for the islands (functions.php → window.HC). */
export type HC = {
  lang: string;
  nextPath: string;
  routes: Record<string, string>;
  media: Record<string, string>;
  brandUrl: string;
  restUrl: string;
  preview?: boolean;
  alt?: Record<string, string | null> | null;
};
export const hc = (): HC =>
  ((globalThis as unknown as { HC?: HC }).HC ?? { lang: "en", nextPath: "/en", routes: {}, media: {}, brandUrl: "", restUrl: "" });

/** A Next.js path ("/en/rooms#x") as this WordPress site's address. */
export function wpHref(href: string): string {
  if (!href.startsWith("/")) return href;
  // A menu entry with a full address (Appearance → Menus) comes back here as "/en/https://…".
  const full = href.match(/^\/(?:en|bs)\/?((?:https?:|mailto:|tel:).*)$/);
  if (full) return full[1];
  const [path, hash] = href.split("#");
  const clean = path.length > 1 ? path.replace(/\/$/, "") : path;
  const routes = hc().routes;
  const to = routes[clean] ?? routes[clean.replace(/^\/(en|bs)(?=\/|$)/, "/$1")];
  // A page added in WordPress: English has no /en/ prefix there, Bosnian keeps /bs/.
  const fallback = clean === "/en" ? "/" : clean.replace(/^\/en\//, "/");
  return (to ?? fallback) + (hash ? `#${hash}` : "");
}

/** /images/... → the media library; /brand/... → the theme's logos. */
export function wpSrc(src: string): string {
  if (!src.startsWith("/")) return src;
  const { media, brandUrl } = hc();
  const key = src.slice(1);
  if (media[key]) return media[key];
  if (src.startsWith("/brand/")) return brandUrl + src.slice("/brand/".length);
  return src;
}
