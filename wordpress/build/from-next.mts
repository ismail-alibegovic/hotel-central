/**
 * Builds the WordPress version from the Next.js site itself, so the two look and behave the same.
 *
 *   npx next build                              (CMS off: the static content)
 *   npx tsx wordpress/build/generate.mts        (pages, slugs, menus, settings → site.json)
 *   npx tsx wordpress/build/from-next.mts       (this file)
 *
 * For every page and language it reads the HTML that Next.js prerendered (.next/server/app/…) and:
 *   - converts the page's <main> into Elementor (free) containers and widgets with the same classes (next/convert.mts);
 *   - converts each brand's footer into an Elementor template (editable in Elementor → Templates);
 *   - records the props of the interactive components (header and menu, booking bar, room carousel, forms…), which the
 *     theme mounts with the very same React components (wordpress/islands);
 * and copies the compiled CSS and fonts of the Next.js build into the theme.
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Window } from "happy-dom";
import sharp from "sharp";
import type { Element as HElement } from "happy-dom";
import { Flight } from "./next/flight.mts";
import { clientCopy } from "../../src/content/clientCopy";
import { census, convertChildren, convertElement, resetIds, type ConvertContext, type ElNode, type Island } from "./next/convert.mts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const NEXT = join(ROOT, ".next");
const APP = join(NEXT, "server", "app");
const SITE_JSON = join(ROOT, "wordpress", "plugin", "hotel-central-setup", "data", "site.json");
const THEME = join(ROOT, "wordpress", "theme", "hotel-central");

type Lang = "en" | "bs";
const LANGS: Lang[] = ["en", "bs"];

// The reference Next.js deployment uses Resend. WordPress uses the hotel's Microsoft 365 mailbox.
const WORDPRESS_PRIVACY_TRANSPORT = {
  en: [
    "When you send the form, the details are passed by our website to an e-mail delivery service (Resend), which delivers them as an e-mail to the hotel at info@hotelcentral.ba.",
    "When you send the form, WordPress sends the details by email to the hotel's Microsoft 365 mailbox at info@hotelcentral.ba. The hotel replies to the email address you provide.",
  ],
  bs: [
    "Kada pošaljete formu, naša stranica prosljeđuje podatke servisu za slanje e-pošte (Resend), koji ih kao e-mail dostavlja hotelu na adresu info@hotelcentral.ba.",
    "Kada pošaljete formu, WordPress šalje podatke e-poštom na hotelski Microsoft 365 sandučić info@hotelcentral.ba. Hotel odgovara na adresu e-pošte koju unesete u formu.",
  ],
} as const;

/** Next.js route (without locale) of each WordPress page key. */
const ROUTES: Record<string, string> = {
  home: "/",
  about: "/about",
  cafe: "/about/cafe",
  faq: "/faq",
  rooms: "/rooms",
  conference: "/meetings-events",
  location: "/location",
  contact: "/contact",
  privacy: "/privacy-policy",
  dayspa: "/dayspa",
  club: "/centralfitnessclub",
  "club-membership": "/centralfitnessclub/membership",
  "club-timetable": "/centralfitnessclub/timetable",
};
/** Old addresses Next.js redirects (next.config.ts). */
const ALIASES: Record<string, string> = { "/spa": "/centralfitnessclub", "/club-spa": "/centralfitnessclub", "/day-spa": "/dayspa", "/restaurant": "/about/cafe", "/cafe": "/about/cafe" };

const site = JSON.parse(readFileSync(SITE_JSON, "utf8"));
for (const p of site.pages as { key: string }[]) {
  if (p.key.startsWith("room-")) ROUTES[p.key] = `/rooms/${p.key.slice(5)}`;
}
const routeToKey = new Map(Object.entries(ROUTES).map(([k, r]) => [r, k]));

function htmlFile(lang: Lang, route: string) {
  return route === "/" ? join(APP, `${lang}.html`) : join(APP, lang, `${route.slice(1)}.html`);
}

const warnings: string[] = [];
const media = new Map<string, string>(); // path → alt
for (const m of site.media as { path: string; alt: string }[]) media.set(m.path, m.alt);
const css = new Map<string, string>();
/** How Next.js offers each photo: key → `sizes`, or the fixed width of its 1x/2x variant. */
const imageSizes: Record<string, { sizes: string; width: number }> = {};

function recordSizes(img: HElement): string {
  const density = /\s2x\b/.test(img.getAttribute("srcset") ?? "") || /\s1x\b/.test(img.getAttribute("srcset") ?? "");
  const entry = density
    ? { sizes: "", width: Number(img.getAttribute("width")) }
    : { sizes: img.getAttribute("sizes") ?? "", width: 0 };
  const key = createHash("sha1").update(JSON.stringify(entry)).digest("hex").slice(0, 8);
  imageSizes[key] = entry;
  return key;
}

function mediaPath(src: string): string | null {
  let p = src;
  if (p.startsWith("/_next/image")) {
    const u = new URL(p, "http://x");
    p = u.searchParams.get("url") ?? "";
  }
  if (!p.startsWith("/")) return null;
  return p.slice(1);
}

function linkFor(href: string): string | null {
  const [pathq, hash] = href.split("#");
  const path = pathq.split("?")[0];
  const m = /^\/(en|bs)(\/.*)?$/.exec(path);
  if (!m) return null;
  let rest = m[2] && m[2] !== "/" ? m[2].replace(/\/$/, "") : "/";
  rest = ALIASES[rest] ?? rest;
  const key = routeToKey.get(rest);
  if (!key) return null;
  return `hc-page://${key}${hash ? `#${hash}` : ""}`;
}

/** Image paths inside props (room photos…) must be in the Media Library too. */
function collectPropMedia(v: unknown) {
  if (typeof v === "string") {
    if (/^\/images\/.+\.(jpe?g|png|webp|avif|svg)$/i.test(v) && !media.has(v.slice(1))) media.set(v.slice(1), "");
  } else if (Array.isArray(v)) v.forEach(collectPropMedia);
  else if (v && typeof v === "object") Object.values(v).forEach(collectPropMedia);
}

function makeCtx(seed: string, flight: Flight, dict: Record<string, unknown> | undefined, locale: Lang): ConvertContext {
  const uses = flight.uses();
  const first = (name: string) => uses.find((u) => u.name === name)?.props;
  return {
    seed,
    css,
    imageSizes: recordSizes,
    warnings,
    link: linkFor,
    media: (src, alt) => {
      const p = mediaPath(src);
      if (p && (!media.get(p) || !media.has(p))) media.set(p, alt || media.get(p) || "");
      return p;
    },
    island: (el: HElement): Island | null => {
      const tag = el.tagName.toLowerCase();
      const cls = el.getAttribute("class") ?? "";
      if (tag === "section" && el.getAttribute("aria-roledescription") === "carousel") {
        const props = first("RoomCarousel");
        if (props) return { name: "RoomCarousel", props };
      }
      if (tag === "section" && el.getAttribute("data-block") === "eventEnquiry") {
        const props = first("EventEnquiry");
        if (props) return { name: "EventEnquiry", props: { ...props, eventCopy: clientCopy.eventForm[locale] } };
      }
      if (tag === "div" && /^relative text-(white|ink)\b/.test(cls) && el.querySelector('button[aria-controls$="-dates"]')) {
        const extra = cls.replace(/^relative text-(white|ink)\s*/, "").trim();
        return { name: "BookingBar", props: { locale, dict: { booking: (dict as Record<string, unknown>)?.booking }, className: extra } };
      }
      if (tag === "div" && cls.startsWith("grid gap-8 lg:grid-cols-[minmax(0,320px)")) {
        const props = first("PriceList");
        if (props) return { name: "PriceList", props };
      }
      if (tag === "nav" && el.querySelector("a[hreflang]")) {
        const props = first("LanguageSwitcher");
        if (props) return { name: "LanguageSwitcher", props };
      }
      return null;
    },
  };
}

const win = new Window();
const parse = (html: string) => new win.DOMParser().parseFromString(html, "text/html");

const HEADER_NAMES = ["Header", "DaySpaHeader", "ClubHeader"];
const chrome: Record<string, Record<string, unknown>> = {}; // brand → lang → { header, footer, wrap, skip }
const cssFiles: string[] = [];
const pageReport: string[] = [];
let htmlClass = "";

for (const page of site.pages as { key: string; brand: string; translations: Record<Lang, { elementor: unknown; next_path?: string; seo_title?: string; seo_description?: string; og_image?: string }> }[]) {
  const route = ROUTES[page.key];
  if (!route) {
    warnings.push(`no Next.js route for page ${page.key}`);
    continue;
  }
  for (const lang of LANGS) {
    const file = htmlFile(lang, route);
    if (!existsSync(file)) {
      warnings.push(`missing prerendered page ${file}`);
      continue;
    }
    const html = readFileSync(file, "utf8");
    for (const m of html.matchAll(/<link rel="stylesheet" href="\/_next\/static\/chunks\/([^"]+\.css)"/g)) {
      if (!cssFiles.includes(m[1])) cssFiles.push(m[1]);
    }
    const flight = new Flight(html);
    const uses = flight.uses();
    collectPropMedia(uses.map((u) => u.props));
    const header = uses.find((u) => HEADER_NAMES.includes(u.name));
    const dictSource = (uses.find((u) => u.name === "Header" || u.name === "Hero")?.props as Record<string, unknown> | undefined)?.dict as
      | Record<string, unknown>
      | undefined;
    const doc = parse(html);
    htmlClass = doc.documentElement.getAttribute("class") ?? htmlClass;
    const main = doc.querySelector("main#content") as unknown as HElement | null;
    if (!main) {
      warnings.push(`no <main> in ${file}`);
      continue;
    }
    if (page.key === "privacy") {
      const [before, after] = WORDPRESS_PRIVACY_TRANSPORT[lang];
      if (!main.innerHTML.includes(before)) {
        throw new Error(`Review changed reference privacy text before generating the ${lang} WordPress page`);
      }
      main.innerHTML = main.innerHTML.replace(before, after);
    }
    resetIds();
    const ctx = makeCtx(`${page.key}:${lang}`, flight, dictSource, lang);
    const elementor: ElNode[] = convertChildren(ctx, main);
    page.translations[lang].elementor = elementor;
    page.translations[lang].next_path = `/${lang}${route === "/" ? "" : route}`;
    const translation = page.translations[lang];
    translation.seo_title = doc.title || undefined;
    translation.seo_description = doc.querySelector('meta[name="description"]')?.getAttribute("content") ?? undefined;
    const og = doc.querySelector('meta[property="og:image"]')?.getAttribute("content");
    if (og) {
      const image = new URL(og, "https://www.hotelcentral.ba").pathname.slice(1);
      if (image.startsWith("images/") && existsSync(join(ROOT, "public", image))) {
        translation.og_image = image;
        if (!media.has(image)) media.set(image, "");
      }
    }

    pageReport.push(`${page.key}/${lang}: ${JSON.stringify(census(elementor))}`);

    // Chrome (header, footer, brand wrapper) once per brand and language.
    const brand = page.brand;
    chrome[brand] ??= {};
    if (!chrome[brand][lang]) {
      const wrapper = main.parentElement as unknown as HElement;
      const wrap = wrapper.tagName === "BODY" ? "" : wrapper.getAttribute("class") ?? "";
      const footerEl = Array.from(wrapper.children).find((c) => c.tagName === "FOOTER") as unknown as HElement | undefined;
      const skip = Array.from(wrapper.children).find((c) => c.tagName === "A" && c.getAttribute("href") === "#content") as unknown as HElement | undefined;
      const headerEl = Array.from(wrapper.children).find((c) => c.tagName === "HEADER") as unknown as HElement | undefined;
      resetIds();
      const fctx = makeCtx(`footer:${brand}:${lang}`, flight, dictSource, lang);
      const footer = footerEl ? [convertElement(fctx, footerEl, false)] : [];
      if (footer[0] && footer[0].elType === "container") (footer[0].settings as Record<string, unknown>).html_tag = "footer";
      // The header's prerendered HTML is shown until the script mounts the component (no jump, and readable without JS).
      const headerHtml = headerEl ? headerEl.outerHTML : "";
      chrome[brand][lang] = {
        wrap,
        skip: skip ? skip.outerHTML : "",
        header: header ? { name: header.name, props: header.props } : null,
        header_html: headerHtml
          .replace(/ style="opacity:0;transform:translateY\(-12px\)"/, "")
          .replace(/\/_next\/image\?url=([^"&]+)[^"]*/g, (_, u) => `hc-media://${decodeURIComponent(u).slice(1)}`)
          .replace(/ srcSet="[^"]*"/g, ""),
        footer,
      };
    }
  }
}

// ---- CSS and fonts from the Next.js build → theme ---------------------------------------------------------------
const cssOut = join(THEME, "assets", "css");
const fontsOut = join(THEME, "assets", "fonts");
rmSync(fontsOut, { recursive: true, force: true });
mkdirSync(cssOut, { recursive: true });
mkdirSync(fontsOut, { recursive: true });
let nextCss = "";
for (const f of cssFiles) {
  let c = readFileSync(join(NEXT, "static", "chunks", f), "utf8");
  c = c.replace(/url\(\.\.\/media\/([^)]+)\)/g, (_, name: string) => {
    copyFileSync(join(NEXT, "static", "media", name), join(fontsOut, name));
    return `url(../fonts/${name})`;
  });
  nextCss += `/* ${f} */\n${c}\n`;
}
writeFileSync(join(cssOut, "next.css"), nextCss);
let gen = "/* Generated by wordpress/build/from-next.mts: inline styles of the Next.js markup, as classes. */\n";
for (const [k, v] of [...css.entries()].sort()) gen += `.${k}{${v}}\n`;
writeFileSync(join(cssOut, "generated.css"), gen);

// Brand logos used by the headers and footers.
mkdirSync(join(THEME, "assets", "brand"), { recursive: true });
// Their smaller WebP copies, as next/image serves them (the media library's photos get theirs on upload, in PHP).
const brandWidths: Record<string, number> = {};
for (const f of readdirSync(join(ROOT, "public", "brand"))) {
  const source = join(ROOT, "public", "brand", f);
  copyFileSync(source, join(THEME, "assets", "brand", f));
  if (!/\.png$/.test(f)) continue;
  const original = (await sharp(source).metadata()).width!;
  for (const width of [96, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048].filter((w) => w < original).concat(original)) {
    await sharp(source).resize({ width }).webp({ quality: 75 }).toFile(join(THEME, "assets", "brand", f.replace(/\.png$/, `-hc${width}.webp`)));
  }
  brandWidths[f] = original;
}
writeFileSync(join(THEME, "assets", "brand", "variants.json"), JSON.stringify(brandWidths, null, 1));
writeFileSync(join(THEME, "assets", "image-sizes.json"), JSON.stringify(imageSizes, null, 1));

// ---- site.json -----------------------------------------------------------------------------------------------------
site.generatedFrom = "Next.js prerender (wordpress/build/from-next.mts)";
site.media = [...media.entries()]
  .filter(([p]) => p.startsWith("images/"))
  .map(([path, alt]) => ({ path, alt }));
site.chrome = chrome;
site.routes = ROUTES;
site.html_class = htmlClass;
writeFileSync(SITE_JSON, JSON.stringify(site, null, 1));

const uniq = [...new Set(warnings)];
console.log(pageReport.join("\n"));
console.log(`CSS: ${cssFiles.length} files, ${(nextCss.length / 1024).toFixed(0)} KB; generated classes: ${css.size}; media: ${site.media.length}`);
console.log(uniq.length ? `Warnings (${uniq.length}):\n  ${uniq.join("\n  ")}` : "No warnings.");
