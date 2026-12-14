// Saves what visitors get from every page of a local site, or compares it with a saved run.
//   node wordpress/qa/public-unchanged.mjs save <dir>      (before the change)
//   node wordpress/qa/public-unchanged.mjs compare <dir>   (after it)
// Compares status, HTML (without per-request values) and page size at desktop and phone widths.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";

const [mode, dir] = process.argv.slice(2);
const base = "http://127.0.0.1:9410";
const routes = JSON.parse(readFileSync(`${dir}.urls.json`, "utf8"));
mkdirSync(dir, { recursive: true });
const clean = (html) => html.replace(/google_font-\w+/g, "").replace(/,"children":\[\]/g, "").replace(/"nonces":\{[^}]*\}/g, "").replace(/"?nonce"?\s*[:=]\s*"[a-f0-9]+"/gi, "").replace(/\?ver=[\w.]+/g, "").replace(/\s+/g, " ");
const browser = await chromium.launch({ channel: process.env.HC_BROWSER || undefined });
const failures = [];
for (const [width, height] of [[1280, 800], [390, 844]]) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
  await context.route(/^(?!http:\/\/127\.0\.0\.1:9410).*/, (r) => r.abort());
  const page = await context.newPage();
  for (const route of routes) {
    const name = `${route.replace(/\W+/g, "_") || "home"}-${width}`;
    const response = await page.goto(base + route, { waitUntil: "networkidle" });
    // Scroll through so lazy images and reveal effects have happened before the picture is taken.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 500) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 40));
      }
      window.scrollTo(0, 0);
      // Lazy images that are hidden at this width never load, so do not wait for them for ever.
      await Promise.race([new Promise((r) => setTimeout(r, 5000)), Promise.all([...document.images].map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))))]);
    });
    const html = clean(await (await context.request.get(base + route)).text());
    const size = await page.evaluate(() => `${document.body.scrollWidth}x${document.body.scrollHeight}`);
    const record = JSON.stringify({ status: response.status(), size, html });
    if (mode === "save") {
      writeFileSync(`${dir}/${name}.json`, record);
    } else if (!existsSync(`${dir}/${name}.json`)) {
      failures.push(`${name}: no saved copy`);
    } else {
      const old = JSON.parse(readFileSync(`${dir}/${name}.json`, "utf8"));
      if (old.status !== response.status()) failures.push(`${name}: status ${old.status} → ${response.status()}`);
      if (old.size !== size) failures.push(`${name}: size ${old.size} → ${size}`);
      if (old.html !== html) {
        let i = 0;
        while (old.html[i] === html[i]) i++;
        failures.push(`${name}: html differs: ${old.html.slice(i - 60, i + 60)} → ${html.slice(i - 60, i + 60)}`);
      }
    }
  }
  await context.close();
}
await browser.close();
console.log(`${mode}: ${routes.length} pages × 2 widths, ${failures.length} differences`);
failures.filter((f) => !process.env.HC_SKIP || !f.includes(process.env.HC_SKIP)).slice(0, 15).forEach((f) => console.log(f));
process.exit(failures.length ? 1 : 0);
