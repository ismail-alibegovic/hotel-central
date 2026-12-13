// Automated accessibility check (axe-core, WCAG 2.x A/AA) of all 38 pages at desktop and mobile width.
// HC_AXE_FILE points to axe.min.js; HC_TARGET=reference checks the Next.js site instead, for comparison.
import { chromium } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

if (!process.env.HC_AXE_FILE) throw new Error("Pass the path to axe.min.js in HC_AXE_FILE");
const candidate = new URL(process.env.HC_CANDIDATE_URL ?? "http://127.0.0.1:9410");
const reference = new URL(process.env.HC_REFERENCE_URL ?? "https://hotel-central-pi.vercel.app");
const useReference = process.env.HC_TARGET === "reference";
const output = resolve(process.env.HC_QA_OUTPUT ?? "../hc-axe");
await mkdir(output, { recursive: true });
const site = JSON.parse(await readFile(new URL("../plugin/hotel-central-setup/data/site.json", import.meta.url)));
const paths = site.pages.flatMap((page) => Object.values(page.translations).map((t) => t.next_path));

const browser = await chromium.launch();
const results = [];
const probe = await browser.newPage();
await probe.goto(candidate.href);
const routes = await probe.evaluate(() => window.HC.routes);
await probe.close();

for (const [size, viewport] of Object.entries({ desktop: { width: 1440, height: 1000 }, mobile: { width: 390, height: 844 } })) {
  const context = await browser.newContext({ viewport, reducedMotion: "reduce", colorScheme: "light" });
  const page = await context.newPage();
  for (const path of paths) {
    const url = useReference ? new URL(path, reference).href : routes[path];
    await page.goto(url, { waitUntil: "load", timeout: 60_000 }).catch(() => page.goto(url, { waitUntil: "load", timeout: 60_000 }));
    // Bring every part into view so lazy photos and reveal animations are done before checking.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 500) {
        window.scrollTo(0, y);
        await new Promise((done) => setTimeout(done, 60));
      }
      window.scrollTo(0, 0);
      await new Promise((done) => setTimeout(done, 800));
    });
    await page.addScriptTag({ path: process.env.HC_AXE_FILE });
    const scan = await page.evaluate(() => window.axe.run({ runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }));
    results.push({
      size,
      path,
      violations: scan.violations.map(({ id, impact, nodes }) => ({
        id,
        impact,
        nodes: nodes.map((n) => ({ target: n.target.join(" "), html: n.html.slice(0, 160), why: n.any.concat(n.all, n.none).map((c) => c.message).join("; ").slice(0, 220) })),
      })),
    });
  }
  await context.close();
}
await browser.close();
await writeFile(resolve(output, `axe-${useReference ? "reference" : "wordpress"}.json`), JSON.stringify(results, null, 1) + "\n");
const byRule = {};
for (const r of results) for (const v of r.violations) (byRule[v.id] ??= []).push(`${r.size}${r.path}:${v.nodes.length}`);
console.log(Object.entries(byRule).map(([id, list]) => `${id}: ${list.length} page views`).join("\n") || "No violations.");
console.log("clean page views:", results.filter((r) => !r.violations.length).length, "of", results.length);
