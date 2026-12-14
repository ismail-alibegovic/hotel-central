// What a visitor sees on a page must also be seen in Elementor's preview: compares both, part by part.
// Needs the loopback QA install. HC_PASSWORD_FILE is required; HC_USER defaults to localqa.
// HC_PAGES: comma separated post ids (default: every page). HC_DEVICE: desktop | tablet | mobile. HC_SHOTS: folder for screenshots.
import { chromium } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const base = process.env.HC_CANDIDATE_URL ?? "http://127.0.0.1:9410";
if (new URL(base).hostname !== "127.0.0.1") throw new Error("Loopback QA install only");
const password = (await readFile(process.env.HC_PASSWORD_FILE, "utf8")).trim();
const device = process.env.HC_DEVICE ?? "desktop";
const shots = process.env.HC_SHOTS;
if (shots) await mkdir(shots, { recursive: true });

/** Runs in the page: every text block and picture inside <main>, the header and the footer, with whether it can be seen. */
function parts() {
  const seen = (el) => {
    let r = el.getBoundingClientRect();
    let box = { l: r.left, t: r.top, r: r.right, b: r.bottom };
    if (r.width < 2 || r.height < 2) return "no size";
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.display === "none") return "display none";
      if (s.visibility === "hidden") return "visibility hidden";
      if (+s.opacity < 0.05) return "opacity 0";
      if (/inset\([^)]*100%/.test(s.clipPath)) return "clipped away";
      if (e !== el && s.display !== "contents" && /hidden|clip/.test(s.overflow + s.overflowY)) {
        const c = e.getBoundingClientRect();
        box = { l: Math.max(box.l, c.left), t: Math.max(box.t, c.top), r: Math.min(box.r, c.right), b: Math.min(box.b, c.bottom) };
        if (box.r - box.l < 2 || box.b - box.t < 2) return `cut off by its box: ${(e.getAttribute("class") || e.tagName).slice(0, 140)} h=${Math.round(c.height)} w=${Math.round(c.width)}`;
      }
    }
    return "";
  };
  const out = {};
  const add = (key, el) => {
    if (el.closest(".elementor-element-overlay, .elementor-add-section, #wpadminbar, .screen-reader-text, .sr-only, .pointer-events-none[aria-hidden]")) return;
    const why = seen(el);
    const old = out[key];
    const r = el.getBoundingClientRect();
    if (!old || (old.why && !why)) out[key] = { why, box: [Math.round(r.left), Math.round(r.width)], cls: (el.getAttribute("class") || "").slice(0, 90) };
  };
  const roots = document.querySelectorAll("header, main, footer");
  for (const root of roots) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent.replace(/\s+/g, " ").trim();
      const el = n.parentElement;
      if (text.length < 2 || !el || el.closest("script, style, noscript, option, svg")) continue;
      add("t:" + text.slice(0, 80).toLowerCase(), el);
    }
    for (const img of root.querySelectorAll("img")) {
      const src = (img.currentSrc || img.src).split("/").pop().replace(/(-hc\d+|-\d+x\d+)?\.\w+(\?.*)?$/, "");
      if (src) add("i:" + src, img);
    }
  }
  return out;
}

async function scrollThrough(frame) {
  await frame.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += window.innerHeight * 0.7) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 400));
  });
}

const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const editor = await context.newPage();
await editor.addLocatorHandler(editor.getByRole("dialog").filter({ hasText: /angie/i }), async () => editor.keyboard.press("Escape"));
const offline = (route) => (new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
await context.route(/.*/, offline);
const jsErrors = [];
editor.on("pageerror", (e) => jsErrors.push(e.message));

await editor.goto(`${base}/wp-login.php`);
await editor.locator("#user_login").fill(process.env.HC_USER ?? "localqa");
await editor.locator("#user_pass").fill(password);
await editor.locator("#wp-submit").click();
await editor.waitForURL("**/wp-admin/**");

let ids = process.env.HC_PAGES?.split(",");
if (!ids) {
  ids = await editor.evaluate(async () => {
    const all = [];
    for (let p = 1; p < 3; p++) {
      const res = await fetch(`/?rest_route=/wp/v2/pages&per_page=100&page=${p}&_fields=id&lang=`);
      if (!res.ok) break;
      all.push(...(await res.json()).map((x) => String(x.id)));
    }
    return all;
  });
}

const visitorContext = await browser.newContext({ reducedMotion: "reduce" });
await visitorContext.route(/.*/, offline);
const visitor = await visitorContext.newPage();
const report = [];
for (const id of ids) {
  const before = jsErrors.length;
  try {
    await editor.goto(`${base}/wp-admin/post.php?post=${id}&action=elementor`, { waitUntil: "domcontentloaded" });
    const frameElement = await editor.locator("#elementor-preview-iframe").elementHandle({ timeout: 60000 });
    const frame = await frameElement.contentFrame();
    await frame.locator("body.elementor-editor-active").waitFor({ timeout: 60000 });
    await editor.locator("#elementor-loading").waitFor({ state: "hidden", timeout: 60000 }).catch(() => {});
    if (device !== "desktop") {
      await editor.evaluate((d) => window.elementor.changeDeviceMode(d), device);
    }
    await editor.waitForTimeout(1500);
    await scrollThrough(frame);
    const inEditor = await frame.evaluate(parts);
    const { width, url } = await frame.evaluate(() => ({ width: window.innerWidth, url: location.href }));
    if (shots) await editor.screenshot({ path: `${shots}/${id}-${device}.png` });

    await visitor.setViewportSize({ width, height: 1000 });
    const clean = new URL(url);
    for (const k of [...clean.searchParams.keys()]) if (/elementor|ver$|preview/.test(k)) clean.searchParams.delete(k);
    await visitor.goto(clean.href, { waitUntil: "load" });
    await scrollThrough(visitor.mainFrame());
    const onSite = await visitor.evaluate(parts);

    const missing = Object.entries(onSite)
      .filter(([key, v]) => !v.why && (!inEditor[key] || inEditor[key].why))
      .map(([key]) => ({ key, why: inEditor[key]?.why ?? "not in the preview", cls: inEditor[key]?.cls }));
    // Seen, but drawn somewhere else or at another size than on the site (beyond the editor's own handles).
    const moved = Object.entries(onSite)
      .filter(([key, v]) => !v.why && inEditor[key] && !inEditor[key].why)
      .filter(([key, v]) => Math.abs(v.box[0] - inEditor[key].box[0]) > 60 || Math.abs(v.box[1] - inEditor[key].box[1]) > 60)
      .map(([key, v]) => ({ key, site: v.box, editor: inEditor[key].box, cls: v.cls }));
    const total = Object.values(onSite).filter((v) => !v.why).length;
    report.push({ id, url: clean.pathname, width, total, missing, moved, errors: jsErrors.slice(before) });
    console.log(`${id} ${clean.pathname} ${device} ${width}px: ${total} visible on the site, ${missing.length} not visible in the editor, ${moved.length} placed differently`);
  } catch (error) {
    report.push({ id, error: String(error).split("\n")[0] });
    console.log(`${id}: ERROR ${String(error).split("\n")[0]}`);
  }
}
await browser.close();
if (process.env.HC_REPORT) await writeFile(process.env.HC_REPORT, JSON.stringify(report, null, 1));
const bad = report.filter((r) => r.error || r.missing.length);
console.log(`${report.length} pages, ${bad.length} with problems`);
process.exit(bad.length ? 1 : 0);
