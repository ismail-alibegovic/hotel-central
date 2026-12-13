// Read-only crawl of every page in the XML sitemap: head tags, headings, links, images, JSON-LD and visible text.
// HC_URL=https://www.hotelcentral.ba HC_OUT=crawl.json node wordpress/qa/seo-crawl.mjs
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = (process.env.HC_URL ?? "http://127.0.0.1:9410").replace(/\/$/, "");
const out = process.env.HC_OUT ?? "seo-crawl.json";
const text = async (url) => (await fetch(url)).text();
const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replaceAll("&amp;", "&"));

// HC_PATHS (a JSON list of paths) replaces the sitemap on a copy that is set to noindex and so has none.
const urls = [];
if (process.env.HC_PATHS) urls.push(...JSON.parse(await readFile(process.env.HC_PATHS)).map((path) => base + path));
else for (const map of locs(await text(`${base}/wp-sitemap.xml`))) urls.push(...locs(await text(map)));

const browser = await chromium.launch();
const page = await browser.newPage({ javaScriptEnabled: false });
const pages = [];
for (const url of urls) {
  const response = await page.goto(url, { waitUntil: "domcontentloaded" });
  const data = await page.evaluate(() => {
    const meta = (selector) => document.querySelector(selector)?.getAttribute("content") ?? "";
    const main = document.querySelector("main") ?? document.body;
    return {
      lang: document.documentElement.lang,
      title: document.title,
      description: meta('meta[name="description"]'),
      robots: meta('meta[name="robots"]'),
      canonical: document.querySelector('link[rel="canonical"]')?.href ?? "",
      hreflang: [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => [l.hreflang, l.href]),
      og: Object.fromEntries([...document.querySelectorAll('meta[property^="og:"], meta[name^="twitter:"]')].map((m) => [m.getAttribute("property") ?? m.name, m.content])),
      icons: [...document.querySelectorAll('link[rel*="icon"]')].map((l) => [l.rel, l.getAttribute("href")]),
      headings: [...document.querySelectorAll("h1,h2,h3")].map((h) => [h.tagName.toLowerCase(), h.textContent.replace(/\s+/g, " ").trim()]),
      images: [...document.images].map((i) => ({ src: i.getAttribute("src"), alt: i.getAttribute("alt"), loading: i.getAttribute("loading") })),
      links: [...document.querySelectorAll("a[href]")].map((a) => ({ href: a.href, text: (a.getAttribute("aria-label") || a.textContent).replace(/\s+/g, " ").trim(), inMain: !!a.closest("main") })),
      jsonld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent),
      text: main.textContent.replace(/\s+/g, " ").trim(),
    };
  });
  pages.push({ url: url.slice(base.length), status: response.status(), ...data });
}
await browser.close();
await writeFile(out, JSON.stringify({ base, pages }, null, 1));
console.log(`${pages.length} pages -> ${out}`);
