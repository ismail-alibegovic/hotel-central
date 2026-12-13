import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const reference = new URL(process.env.HC_REFERENCE_URL ?? "https://hotel-central-pi.vercel.app");
const candidate = new URL(process.env.HC_CANDIDATE_URL ?? "http://127.0.0.1:9410");
const output = resolve(process.env.HC_QA_OUTPUT ?? "../work/hc-screenshots");
const maxDiff = Number(process.env.HC_MAX_PIXEL_DIFF ?? 0.01);
const viewports = {
  desktop: { width: 1440, height: 1000 },
  tablet: { width: 768, height: 1024 },
  mobile: { width: 390, height: 844 },
};
const site = JSON.parse(await readFile(new URL("../plugin/hotel-central-setup/data/site.json", import.meta.url)));
const paths = site.pages.flatMap((page) => Object.values(page.translations).map(({ next_path }) => next_path));
if (paths.length !== 38 || new Set(paths).size !== 38 || paths.some((entry) => !/^\/(en|bs)(\/|$)/.test(entry))) {
  throw new Error("Expected 38 distinct EN and BS paths in the import manifest");
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch();
const credentials = process.env.HC_HTTP_USER && process.env.HC_HTTP_PASSWORD
  ? { username: process.env.HC_HTTP_USER, password: process.env.HC_HTTP_PASSWORD, origin: candidate.origin }
  : undefined;
const context = (viewport, candidateCredentials) => browser.newContext({
  viewport, reducedMotion: "reduce", colorScheme: "light", httpCredentials: candidateCredentials,
});

async function snapshot(page, url, file) {
  const status = (await page.goto(url, { waitUntil: "domcontentloaded" }))?.status();
  await page.waitForLoadState("load", { timeout: 10_000 }).catch(() => {});
  await page.evaluate(() => new Promise((done) => setTimeout(done, 1200)));
  if (status !== 200) throw new Error(`HTTP ${status} for ${new URL(url).pathname}`);
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (const image of document.images) image.loading = "eager";
    for (let y = 0; y < document.body.scrollHeight; y += Math.round(window.innerHeight * 0.55)) {
      window.scrollTo(0, y);
      await new Promise((done) => setTimeout(done, 110));
    }
    window.scrollTo(0, 0);
    await Promise.race([
      Promise.allSettled([...document.images].map((image) => image.decode())),
      new Promise((done) => setTimeout(done, 5000)),
    ]);
    await new Promise((done) => setTimeout(done, 1000));
  });
  const info = await page.evaluate(() => ({
    language: document.documentElement.lang,
    h1: [...document.querySelectorAll("h1")].map((element) => element.textContent?.trim()),
    overflow: document.documentElement.scrollWidth - innerWidth,
    canonical: document.querySelector('link[rel="canonical"]')?.getAttribute("href"),
    robots: document.querySelector('meta[name="robots"]')?.getAttribute("content"),
    brokenImages: [...document.images].filter((image) => image.complete && !image.naturalWidth).length,
  }));
  await page.screenshot({ path: file, fullPage: true, animations: "disabled", timeout: 25_000 });
  return info;
}

async function difference(referencePath, candidatePath, diffPath) {
  const toRgb = (file) => sharp(file).flatten({ background: "#fff" }).toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const [ref, wp] = await Promise.all([toRgb(referencePath), toRgb(candidatePath)]);
  const { width, height } = ref.info;
  const comparedHeight = Math.min(height, wp.info.height);
  const comparedWidth = Math.min(width, wp.info.width);
  const diff = Buffer.alloc(comparedWidth * comparedHeight * 3);
  let changedPixels = 0;
  for (let y = 0; y < comparedHeight; y++) {
    for (let x = 0; x < comparedWidth; x++) {
      const a = (y * width + x) * 3;
      const b = (y * wp.info.width + x) * 3;
      const c = (y * comparedWidth + x) * 3;
      const change = Math.max(
        Math.abs(ref.data[a] - wp.data[b]),
        Math.abs(ref.data[a + 1] - wp.data[b + 1]),
        Math.abs(ref.data[a + 2] - wp.data[b + 2]),
      ) > 24;
      if (change) changedPixels++;
      diff[c] = change ? 212 : Math.round(ref.data[a] * 0.35 + 165);
      diff[c + 1] = change ? 19 : Math.round(ref.data[a + 1] * 0.35 + 165);
      diff[c + 2] = change ? 85 : Math.round(ref.data[a + 2] * 0.35 + 165);
    }
  }
  const total = Math.max(width * height, wp.info.width * wp.info.height);
  const ratio = (changedPixels + total - comparedWidth * comparedHeight) / total;
  if (ratio > maxDiff) await sharp(diff, { raw: { width: comparedWidth, height: comparedHeight, channels: 3 } }).png().toFile(diffPath);
  return { ratio, referenceWidth: width, referenceHeight: height, candidateWidth: wp.info.width, candidateHeight: wp.info.height };
}

const results = [];
try {
  const initial = await context(viewports.desktop, credentials);
  const page = await initial.newPage();
  await page.goto(candidate.href, { waitUntil: "domcontentloaded" });
  const routes = await page.evaluate(() => globalThis.HC?.routes);
  await initial.close();
  if (!routes || paths.some((path) => !routes[path])) throw new Error("Candidate did not expose all 38 reference-to-WordPress routes");
  await Promise.all(Object.entries(viewports).map(async ([size, viewport]) => {
    const [referCtx, candCtx] = await Promise.all([context(viewport), context(viewport, credentials)]);
    const [refPage, wpPage] = await Promise.all([referCtx.newPage(), candCtx.newPage()]);
    const dir = resolve(output, size);
    await mkdir(dir, { recursive: true });
    try {
      for (const path of paths) {
        const slug = path.slice(1).replaceAll("/", "_");
        const referenceFile = resolve(dir, `${slug}-vercel.png`);
        const candidateFile = resolve(dir, `${slug}-wordpress.png`);
        const diffFile = resolve(dir, `${slug}-diff.png`);
        const wpUrl = new URL(routes[path], candidate);
        if (wpUrl.origin !== candidate.origin) throw new Error("WordPress routed the candidate to a different origin");
        try {
          const captures = await Promise.allSettled([
            snapshot(refPage, new URL(path, reference).href, referenceFile),
            snapshot(wpPage, wpUrl.href, candidateFile),
          ]);
          const failed = captures.find((capture) => capture.status === "rejected");
          if (failed) throw failed.reason;
          const [ref, wp] = captures.map((capture) => capture.value);
          const diff = await difference(referenceFile, candidateFile, diffFile);
          results.push({ size, path, candidatePath: wpUrl.pathname, status: diff.ratio <= maxDiff ? "pass" : "different", ...diff, ref, wp });
        } catch (error) {
          results.push({ size, path, status: "error", error: String(error).split("\n")[0] });
        }
        console.log(size, path, results.at(-1).status);
      }
    } finally {
      await Promise.all([referCtx.close(), candCtx.close()]);
    }
  }));
} finally {
  await browser.close();
  results.sort((a, b) => a.size.localeCompare(b.size) || a.path.localeCompare(b.path));
  await writeFile(resolve(output, "visual-results.json"), JSON.stringify({ maxDiff, checks: results }, null, 2) + "\n");
}
if (results.length !== 114 || results.some(({ status }) => status !== "pass")) process.exitCode = 1;
