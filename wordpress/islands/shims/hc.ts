/** What the WordPress theme prints for the islands (functions.php → window.HC). */
export type HC = {
  lang: string;
  nextPath: string;
  routes: Record<string, string>;
  media: Record<string, string>;
  brandUrl: string;
  /** Photo address → original width, for the photos that have next/image-like WebP copies. */
  variants?: Record<string, number>;
  restUrl: string;
  preview?: boolean;
  /** Room booking address from Appearance → Customize. */
  booking?: string;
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

const WIDTHS = [32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840];
const STORED = [96, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048];

/** next/image's src and srcset for a photo WordPress holds copies of (the same rules as inc/images.php). */
export function wpSrcSet(url: string, sizes: string | undefined, width: number): { src: string; srcSet?: string } {
  const original = hc().variants?.[url];
  if (!original) return { src: url };
  const stored = [...STORED.filter((w) => w < original), original];
  const copy = (w: number) => url.replace(/\.[A-Za-z0-9]+$/, `-hc${stored.find((s) => s >= w) ?? original}.webp`);
  if (!sizes && width) {
    const widths = [...new Set([width, width * 2].map((w) => WIDTHS.find((s) => s >= w) ?? 3840))];
    return { src: copy(widths[widths.length - 1]), srcSet: widths.map((w, i) => `${copy(w)} ${i + 1}x`).join(", ") };
  }
  const vw = [...(sizes ?? "").matchAll(/(^|\s)(1?\d?\d)vw/g)].map((m) => Number(m[2]));
  const offered = vw.length ? WIDTHS.filter((w) => w >= (640 * Math.min(...vw)) / 100) : WIDTHS;
  return { src: copy(3840), srcSet: offered.map((w) => `${copy(w)} ${w}w`).join(", ") };
}
