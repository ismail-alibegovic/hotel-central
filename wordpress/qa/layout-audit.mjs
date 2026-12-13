// Layout audit of every page at phone, tablet and desktop widths: text that leaves its column or the screen, text
// drawn over other text, cut-off text, words broken in the middle, sideways scrolling and distorted or missing photos.
// Read-only (GET requests and clicks on the menu/answers; nothing is submitted).
//
//   HC_URL=http://127.0.0.1:9410 HC_PATHS=paths.json HC_OUT=dir node wordpress/qa/layout-audit.mjs
//   HC_ENGINE=webkit|firefox|chromium  HC_WIDTHS=320,1440  HC_SHOTS=0  HC_STRICT=1 (exit 1 on any finding)
import { mkdir, readFile, writeFile } from "node:fs/promises";
import * as playwright from "@playwright/test";

const base = (process.env.HC_URL ?? "http://127.0.0.1:9410").replace(/\/$/, "");
const out = process.env.HC_OUT ?? "layout-audit";
const engine = process.env.HC_ENGINE ?? "chromium";
const shots = process.env.HC_SHOTS !== "0";
const heights = { 320: 568, 375: 812, 390: 844, 430: 932, 768: 1024, 1024: 768, 1280: 800, 1366: 768, 1440: 900, 1512: 982, 1920: 1080, 2560: 1440 };
const widths = (process.env.HC_WIDTHS ?? Object.keys(heights).join(",")).split(",").map(Number);
const paths = JSON.parse(await readFile(process.env.HC_PATHS ?? "paths.json"));
const slug = (path) => path.replace(/^\/|\/$/g, "").replaceAll("/", "_") || "home";

/** Runs in the page. */
function inspect() {
  const vw = document.documentElement.clientWidth;
  const found = [];
  const name = (el) => {
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 6).join(".") : "";
    return el.tagName.toLowerCase() + (cls ? "." + cls : "");
  };
  const report = (kind, el, text, px, extra) => found.push({ kind, el: name(el), text: text.replace(/\s+/g, " ").trim().slice(0, 80), px: Math.round(px), ...extra });
  const shown = (el) => {
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) < 0.05) return false;
      if (node.hasAttribute("inert") || (node.tagName === "DETAILS" && !node.open && !el.closest("summary"))) return false;
      if (/(^|\s)sr-only(\s|$)/.test(node.getAttribute("class") ?? "")) return false;
    }
    return true;
  };
  const blockOf = (el) => {
    let node = el;
    while (node.parentElement && ["inline", "contents"].includes(getComputedStyle(node).display)) node = node.parentElement;
    return node;
  };
  // The nearest ancestor that clips in one direction: a heading's reveal mask clips only top and bottom.
  const clipper = (el, axis) => {
    for (let node = el; node && node !== document.body; node = node.parentElement) {
      if (/(hidden|clip|auto|scroll)/.test(getComputedStyle(node)[axis])) return node;
    }
    return null;
  };
  // What a piece of text that has left its box runs into: a photo, or nothing but empty space.
  const onImage = (r) =>
    [...document.images].some((image) => {
      const i = image.getBoundingClientRect();
      return shown(image) && Math.min(r.right, i.right) - Math.max(r.left, i.left) > 4 && Math.min(r.bottom, i.bottom) - Math.max(r.top, i.top) > r.height * 0.3;
    });
  const layered = (el) => {
    for (let node = el; node; node = node.parentElement) if (["fixed", "sticky"].includes(getComputedStyle(node).position)) return true;
    return false;
  };

  const lines = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const el = node.parentElement;
    if (!node.textContent.trim() || !el || el.closest("script,style,noscript,select,svg") || !shown(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter((r) => r.width > 2 && r.height > 2);
    if (!rects.length) continue;
    const block = blockOf(el);
    const box = block.getBoundingClientRect();
    const clipX = clipper(el, "overflowX");
    const clipY = clipper(el, "overflowY");
    const scroller = clipX && /(auto|scroll)/.test(getComputedStyle(clipX).overflowX);
    const text = node.textContent;
    for (const r of rects) {
      if (box.width > 2 && !scroller) {
        const past = Math.max(r.right - box.right, box.left - r.left);
        if (past > 2) report("text-outside-box", block, text, past, onImage(r) ? { over: "image" } : {});
      }
      if (!scroller) {
        const past = Math.max(r.right - vw, -r.left);
        // A closed side panel parks its text a whole screen away; only partly visible text is a fault.
        if (past > 1 && r.left < vw && r.right > 0) report("text-outside-screen", block, text, past);
        const cx = clipX?.getBoundingClientRect();
        const cy = clipY?.getBoundingClientRect();
        const x = cx ? Math.max(r.right - cx.right, cx.left - r.left) : 0;
        const y = cy ? Math.max(r.bottom - cy.bottom, cy.top - r.top) : 0;
        const visible = !cx || (r.right > cx.left && r.left < cx.right);
        if (visible && (x > 2 || y > r.height * 0.3)) report("text-cut-off", block, text, Math.max(x, y));
      }
      if (!layered(el)) lines.push({ el, block, r, text });
    }
    // A word on two lines: the column is narrower than the word.
    for (const match of text.matchAll(/[\p{L}\p{N}]{4,}/gu)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const tops = new Set([...range.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top / 4)));
      if (tops.size > 1) report("word-broken", block, match[0], 0);
    }
  }

  lines.sort((a, b) => a.r.top - b.r.top);
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length && lines[j].r.top < lines[i].r.bottom; j++) {
      const a = lines[i];
      const b = lines[j];
      if (a.block === b.block || a.block.contains(b.block) || b.block.contains(a.block)) continue;
      const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      // The same words on exactly the same spot are two layers of one effect, not a collision.
      if (a.text === b.text && Math.abs(a.r.left - b.r.left) < 1 && Math.abs(a.r.top - b.r.top) < 1) continue;
      // Tight display leading makes neighbouring line boxes touch; only a real collision counts.
      if (x > 3 && y > Math.min(a.r.height, b.r.height) * 0.3) report("text-overlap", a.block, `${a.text.trim()} ⟂ ${b.text.trim()}`, x);
    }
  }

  const root = document.documentElement;
  if (root.scrollWidth - vw > 1) report("page-scrolls-sideways", root, "", root.scrollWidth - vw);
  for (const image of document.images) {
    if (!shown(image)) continue;
    if (image.complete && !image.naturalWidth) report("image-missing", image, image.currentSrc || image.src, 0);
    const r = image.getBoundingClientRect();
    if (image.naturalWidth && r.width > 40 && r.height > 40 && getComputedStyle(image).objectFit === "fill") {
      const skew = Math.abs(r.width / r.height / (image.naturalWidth / image.naturalHeight) - 1);
      if (skew > 0.04) report("image-distorted", image, image.currentSrc, skew * 100);
    }
  }
  const unique = new Map();
  for (const f of found) {
    const key = f.kind + f.el + f.text;
    if (!unique.has(key) || unique.get(key).px < f.px) unique.set(key, f);
  }
  return [...unique.values()];
}

async function settle(page) {
  await page.waitForLoadState("load", { timeout: 15_000 }).catch(() => {});
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (const image of document.images) image.loading = "eager";
    for (let y = 0; y < document.body.scrollHeight; y += Math.round(innerHeight * 0.7)) {
      scrollTo({ top: y, behavior: "instant" });
      await new Promise((done) => setTimeout(done, 40));
    }
    scrollTo({ top: 0, behavior: "instant" });
    await Promise.race([
      Promise.allSettled([...document.images].map((image) => image.decode())),
      new Promise((done) => setTimeout(done, 6000)),
    ]);
    await new Promise((done) => setTimeout(done, 700));
  });
}

await mkdir(`${out}/shots`, { recursive: true });
const browser = await playwright[engine].launch();
const jobs = widths.flatMap((width) => paths.map((path) => ({ width, path })));
const results = [];
async function worker() {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const { width, path } = job;
    const context = await browser.newContext({
      viewport: { width, height: heights[width] ?? Math.round(width * 0.62) },
      reducedMotion: "reduce",
      ...(width < 768 && engine !== "firefox" ? { isMobile: true, hasTouch: true } : {}),
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    try {
      const status = (await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 45_000 })).status();
      await settle(page);
      const issues = await page.evaluate(inspect);
      if (shots) await page.screenshot({ path: `${out}/shots/${width}_${slug(path)}.jpg`, type: "jpeg", quality: 55, fullPage: true, animations: "disabled" });
      // States after interaction: every answer open, then the menu open.
      if (await page.locator("main details").count()) {
        await page.evaluate(() => document.querySelectorAll("main details").forEach((d) => (d.open = true)));
        issues.push(...(await page.evaluate(inspect)).map((i) => ({ ...i, state: "answers-open" })));
      }
      const menu = page.locator('header button[aria-haspopup="dialog"], header button[aria-expanded]').first();
      if (await menu.isVisible().catch(() => false)) {
        await menu.click();
        await page.waitForTimeout(900);
        const panel = await page.evaluate(inspect);
        issues.push(...panel.filter((i) => !issues.some((o) => o.kind === i.kind && o.el === i.el && o.text === i.text)).map((i) => ({ ...i, state: "menu-open" })));
        if (shots && [320, 390, 768, 1440].includes(width) && ["/", "/dayspa/", "/centralfitnessclub/", "/bs/pocetna/"].includes(path)) {
          await page.screenshot({ path: `${out}/shots/${width}_${slug(path)}_menu.jpg`, type: "jpeg", quality: 55 });
        }
      }
      results.push({ path, width, status, errors, issues });
    } catch (error) {
      results.push({ path, width, status: 0, errors: [String(error.message).split("\n")[0]], issues: [] });
    }
    await context.close();
    if (results.length % 50 === 0) console.log(`${results.length} done`);
  }
}
await Promise.all(Array.from({ length: Number(process.env.HC_JOBS ?? 4) }, worker));
await browser.close();
results.sort((a, b) => a.path.localeCompare(b.path) || a.width - b.width);
await writeFile(`${out}/results.json`, JSON.stringify({ base, engine, results }, null, 1));

const counts = {};
for (const r of results) for (const i of r.issues) counts[i.kind] = (counts[i.kind] ?? 0) + 1;
const failed = results.filter((r) => r.status !== 200 || r.errors.length);
console.log(`${engine}: ${results.length} page/width checks, failed loads or script errors: ${failed.length}`, counts);
if (process.env.HC_STRICT === "1" && (failed.length || Object.keys(counts).length)) process.exitCode = 1;
