import { expect, chromium } from "@playwright/test";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const base = new URL(process.env.HC_CANDIDATE_URL ?? "http://127.0.0.1:9410");
if (base.hostname !== "127.0.0.1") throw new Error("Form and editor QA require the loopback-only site with its local mail sink");
const output = resolve(process.env.HC_QA_OUTPUT ?? "../hc-functional");
await mkdir(output, { recursive: true });
const data = JSON.parse(await readFile(new URL("../plugin/hotel-central-setup/data/site.json", import.meta.url)));
const redirects = JSON.parse(await readFile(new URL("../plugin/hotel-central-setup/data/redirects.json", import.meta.url)));
const browser = await chromium.launch();
const results = [];
const network = [];
const errors = [];
const localPaths = new Set();
const externalLinks = new Set();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: "Europe/Sarajevo", reducedMotion: "reduce" });
await context.addInitScript(() => {
  // Verify the generated booking URL without visiting the external engine.
  window.open = (url) => { globalThis.bookingOpened = String(url); return null; };
});
await context.route(/.*/, (route) => {
  if (new URL(route.request().url()).origin === base.origin) return route.continue();
  return route.abort();
});
const page = await context.newPage();
page.on("pageerror", (error) => errors.push({ location: new URL(page.url()).pathname, error: error.message }));
page.on("response", (response) => {
  const url = new URL(response.url());
  if (url.origin === base.origin && response.status() >= 400) network.push([url.pathname, response.status()]);
});
async function check(name, action) {
  try {
    const details = await action();
    results.push({ name, status: "pass", ...(details ?? {}) });
    console.log("PASS", name);
  } catch (error) {
    results.push({ name, status: "fail", error: String(error).split("\n").filter(Boolean).slice(0, 6).join("\n") });
    console.log("FAIL", name);
  }
}
async function open(path) {
  const res = await page.goto(path, { waitUntil: "domcontentloaded" });
  expect(res?.status(), path).toBe(200);
}
async function destination(url) {
  const response = await context.request.get(url, { maxRedirects: 0 });
  return { status: response.status(), location: response.headers().location };
}
try {
  await open(base.href);
  const routes = await page.evaluate(() => window.HC?.routes);
  if (!routes) throw new Error("No WordPress routes found");
  for (const entry of data.pages) {
    for (const [language, translation] of Object.entries(entry.translations)) {
      const path = translation.next_path;
      await check(`Page, SEO and media ${path}`, async () => {
        await open(routes[path]);
        const metrics = await page.evaluate(async () => {
          await document.fonts.ready;
          return {
            lang: document.documentElement.lang,
            title: document.title,
            h1: document.querySelectorAll("h1").length,
            headers: document.querySelectorAll("header").length,
            footers: document.querySelectorAll("footer").length,
            canonical: document.querySelector('link[rel="canonical"]')?.href,
            description: document.querySelector('meta[name="description"]')?.content,
            robots: document.querySelector('meta[name="robots"]')?.content,
            og: document.querySelector('meta[property="og:url"]')?.content,
            ogImage: document.querySelector('meta[property="og:image"]')?.content,
            alternates: [...document.querySelectorAll("link[hreflang]")].map((link) => [link.hreflang, link.href]),
            overflow: document.documentElement.scrollWidth - innerWidth,
            lcp: performance.getEntriesByType("largest-contentful-paint").at(-1)?.startTime,
            links: [...document.querySelectorAll("a[href]")].map((link) => link.href),
            images: [...document.querySelectorAll("img")].map((img) => ({ src: img.src, altPresent: img.hasAttribute("alt") })),
          };
        });
        for (const href of metrics.links) {
          if (!/^https?:/.test(href)) continue;
          const url = new URL(href);
          if (url.origin === base.origin) localPaths.add(url.pathname + url.search);
          else externalLinks.add(url.hostname);
        }
        expect(metrics.lang.toLowerCase()).toMatch(new RegExp(`^${language}`));
        expect(metrics.h1).toBe(1);
        expect(metrics.headers).toBeGreaterThan(0);
        expect(metrics.footers).toBeGreaterThan(0);
        expect(metrics.canonical).toBe(routes[path]);
        expect(metrics.og).toBe(routes[path]);
        expect(metrics.description).toBeTruthy();
        expect(metrics.robots).toContain("noindex");
        expect(metrics.alternates.some(([lang]) => /^en/i.test(lang))).toBe(true);
        expect(metrics.alternates.some(([lang]) => /^bs/i.test(lang))).toBe(true);
        expect(metrics.alternates.some(([lang]) => lang === "x-default")).toBe(true);
        expect(metrics.images.filter((img) => !img.altPresent)).toEqual([]);
        expect(metrics.overflow).toBeLessThanOrEqual(1);
        delete metrics.links;
        delete metrics.images;
        return { metrics };
      });
    }
  }

  for (const [source, [action, key, language]] of Object.entries(redirects)) {
    await check(`Redirect ${source}`, async () => {
      const res = await destination(new URL(source, base).href);
      expect(res.status).toBe(Number(action));
      if (action === "301") {
        const translation = data.pages.find((item) => item.key === key).translations[language];
        const target = new URL(res.location, base);
        expect(target.href).toBe(routes[translation.next_path]);
        expect((await destination(target.href)).status).toBe(200);
      }
    });
  }

  await check("Internal link destinations", async () => {
    const bad = [];
    const list = [...localPaths];
    for (let start = 0; start < list.length; start += 8) {
      await Promise.all(list.slice(start, start + 8).map(async (path) => {
        const response = await context.request.get(new URL(path, base).href, { maxRedirects: 6 });
        if (!response.ok()) bad.push([path, response.status()]);
      }));
    }
    expect(bad).toEqual([]);
    return { internalCount: list.length, externalHosts: [...externalLinks].sort() };
  });

  for (const lang of ["en", "bs"]) {
    await check(`Mobile menu and language switch ${lang}`, async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await open(routes[`/${lang}`]);
      const header = page.locator('header').first();
      const trigger = header.getByRole("button", { name: /^(menu|meni)$/i }).first();
      await trigger.click();
      await expect(header.getByRole("button", { name: /close|zatvori/i }).first()).toBeVisible();
      const next = lang === "en" ? "bs" : "en";
      const language = page.locator(`a[hreflang^="${next}"]:visible`).first();
      await expect(language).toBeVisible();
      await language.click();
      await expect(page.locator("html")).toHaveAttribute("lang", new RegExp(`^${next}`, "i"));
    });

    await check(`Booking URL and carousel ${lang}`, async () => {
      await page.setViewportSize({ width: 1440, height: 1000 });
      await open(routes[`/${lang}`]);
      const booking = page.locator('[data-island="BookingBar"]').first();
      await expect(booking).toHaveAttribute("data-mounted", "1");
      await booking.locator('button[aria-controls$="-dates"]').first().click();
      const dates = booking.locator("button[data-date]:enabled");
      const arrival = await dates.nth(1).getAttribute("data-date");
      const departure = await dates.nth(3).getAttribute("data-date");
      await dates.nth(1).click();
      await dates.nth(3).click();
      const done = booking.getByRole("button", { name: /^(done|gotovo|potvrdi)$/i });
      const datesButton = booking.locator('button[aria-controls$="-dates"]').first();
      if (await datesButton.getAttribute("aria-expanded") === "true") await datesButton.click();
      await expect(datesButton).toHaveAttribute("aria-expanded", "false");
      const guestsButton = booking.locator('button[aria-controls$="-guests"]').first();
      await guestsButton.click();
      await expect(guestsButton).toHaveAttribute("aria-expanded", "true");
      await booking.getByRole("button", { name: /(?:adults|odrasli) \+/i }).click();
      await booking.getByRole("button", { name: /(?:children|djeca) \+/i }).click();
      if (await done.isVisible()) await done.click();
      else await guestsButton.click();
      await booking.getByRole("button", { name: /let.s go|kreni|idemo|pretraži|rezerviši/i }).first().click();
      const target = new URL(await page.evaluate(() => window.bookingOpened));
      expect(target.origin).toBe("https://letsbook.me");
      expect(Object.fromEntries(target.searchParams)).toEqual({ checkin: arrival, checkout: departure, adults: "3", children: "1" });
      const carousel = page.locator('[data-island="RoomCarousel"]');
      await expect(carousel).toHaveAttribute("data-mounted", "1");
      const next = carousel.getByRole("button", { name: /^(next|sljedeća|sljedeće):/i });
      const original = await next.first().getAttribute("aria-label");
      await next.first().click();
      await expect(next.first()).not.toHaveAttribute("aria-label", original);
    });

    await check(`SPA price category ${lang}`, async () => {
      await open(routes[`/${lang}/dayspa`]);
      const price = page.locator('[data-island="PriceList"]');
      await expect(price).toHaveAttribute("data-mounted", "1");
      const tab = price.getByRole("tab").nth(1);
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      await expect(price.getByRole("tabpanel").filter({ visible: true })).toContainText("KM");
    });
  }

  await check("Local conference form UI, validation and mail sink", async () => {
    await open(routes["/en/meetings-events"]);
    const form = page.locator('[data-island="EventEnquiry"] form');
    await form.getByRole("button", { name: /request/i }).click();
    await expect(form.locator("#ee-err-name")).toBeVisible();
    await form.locator("#ee-name").fill("Local QA");
    await form.locator("#ee-email").fill("qa-sender@example.invalid");
    await form.locator('input[name="consent"]').check();
    const sent = page.waitForResponse((response) => response.url().includes("/hc/v1/contact") && response.request().method() === "POST");
    await form.getByRole("button", { name: /request/i }).click();
    expect((await sent).status()).toBe(200);
    await expect(form.getByText(/thank you/i)).toBeVisible();
  });

  await check("REST consent, honeypot and local rate limit", async () => {
    const url = new URL("/wp-json/hc/v1/contact", base).href;
    const payload = { name: "Local QA", email: "qa-sender@example.invalid", message: "Synthetic local conference enquiry.", consent: true };
    const server = (data) => context.request.post(url, { data });
    expect((await server({ ...payload, consent: false })).status()).toBe(422);
    expect((await server({ ...payload, company: "synthetic honeypot" })).status()).toBe(200);
    const statuses = [];
    for (let run = 0; run < 6; run++) statuses.push((await server(payload)).status());
    expect(statuses).toContain(429);
    return { statuses };
  });

  if (process.env.HC_AXE_FILE) {
    const axe = process.env.HC_AXE_FILE;
    for (const path of Object.keys(routes).filter((path) => ["/en", "/bs", "/en/dayspa", "/en/meetings-events", "/bs/centralfitnessclub"].includes(path))) {
      await check(`Accessibility sample ${path}`, async () => {
        await open(routes[path]);
        await page.addScriptTag({ path: axe });
        const scan = await page.evaluate(() => window.axe.run({ runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }));
        const violations = scan.violations.map(({ id, impact, nodes }) => ({ id, impact, nodes: nodes.length, targets: nodes.slice(0, 10).map((node) => node.target) }));
        if (violations.length) console.log(path, JSON.stringify(violations));
        return { automatedStatus: violations.length ? "violations" : "none detected", violations };
      });
    }
  }
} finally {
  await browser.close();
  await writeFile(resolve(output, "functional-results.json"), JSON.stringify({ checks: results, errors, network, externalMailSent: false }, null, 2) + "\n");
}
if (results.some(({ status, automatedStatus }) => status === "fail" || automatedStatus === "violations") || errors.length > 0) process.exitCode = 1;
