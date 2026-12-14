// Walks through the hotel's editing requirements in a real browser against a disposable local WordPress
// (needs DOCKER_HOST; container hc-candidate-wp). Test users get random passwords and are removed afterwards.
//   node wordpress/qa/requirements.e2e.mjs [screenshot-dir]
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";

const base = "http://127.0.0.1:9410";
const out = process.argv[2] ?? "../e2e-requirements";
const axeFile = process.env.HC_AXE_FILE ?? "node_modules/axe-core/axe.min.js";
mkdirSync(out, { recursive: true });
const container = process.env.HC_WP_CONTAINER ?? "hc-candidate-wp";
const docker = (...args) => execFileSync("docker", args, { encoding: "utf8" });
const wp = (...args) => docker("exec", "-u", "www-data", container, "php", "/tmp/wp-cli.phar", "--require=/tmp/hc-import-context.php", ...args).trim();

let passed = 0;
const failed = [];
const check = (name, ok) => (ok ? passed++ : failed.push(name));

// Local mail is captured, never sent.
writeFileSync(`${out}/capture.php`, "<?php add_filter('pre_wp_mail', function ($r, $a) { file_put_contents('/tmp/hc-mail-full.json', wp_json_encode($a)); return $r; }, 5, 2);\n");
docker("cp", `${out}/capture.php`, `${container}:/var/www/html/wp-content/mu-plugins/qa-mail-capture.php`);
docker("exec", container, "chmod", "644", "/var/www/html/wp-content/mu-plugins/qa-mail-capture.php");

const users = {
  editor: { login: "urednik-proba", role: "hc_editor", pass: randomBytes(18).toString("base64url") },
  admin: { login: "admin-proba", role: "administrator", pass: randomBytes(18).toString("base64url") },
};
for (const u of Object.values(users)) {
  try { wp("user", "delete", u.login, "--yes"); } catch {}
  wp("user", "create", u.login, `${u.login}@example.invalid`, `--role=${u.role}`, `--user_pass=${u.pass}`);
}
const map = JSON.parse(wp("option", "get", "hc_page_map", "--format=json"));
const url = (id) => wp("post", "list", "--post_type=page", `--post__in=${id}`, "--field=url");
const meta = (id, key) => { try { return wp("post", "meta", "get", String(id), key); } catch { return ""; } };
const status = (id) => wp("post", "get", String(id), "--field=post_status");

async function axe(page, selector) {
  await page.addScriptTag({ path: axeFile });
  return page.evaluate(async (s) => (await window.axe.run(s)).violations.map((v) => v.id), selector);
}

const browser = await chromium.launch(process.env.HC_BROWSER ? { channel: process.env.HC_BROWSER } : {});
async function session(user, viewport = { width: 1280, height: 850 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  if (user) {
    await page.goto(`${base}/wp-login.php`);
    await page.fill("#user_login", user.login);
    await page.fill("#user_pass", user.pass);
    await Promise.all([page.waitForURL(/wp-admin/), page.click("#wp-submit")]);
  }
  return { context, page };
}
const shot = (page, name, options) => page.screenshot({ path: `${out}/${name}.png`, ...options });

async function prepare(page, id) {
  await page.goto(`${base}/wp-admin/edit.php?post_type=page&lang=en`);
  const row = page.locator(`#post-${id}`);
  await row.hover();
  await row.getByRole("link", { name: "Pripremi izmjene" }).click();
  await page.waitForURL(/post_status=draft/);
  return Number(wp("post", "list", "--post_type=page", "--post_status=draft,pending", "--meta_key=_hc_review_of", `--meta_value=${id}`, "--field=ID"));
}
async function openElementor(page, id) {
  await page.goto(`${base}/wp-admin/post.php?post=${id}&action=elementor`);
  await page.waitForFunction(() => window.elementor?.getPreviewContainer?.()?.children?.length > 0, null, { timeout: 120000 });
  await page.waitForTimeout(3000);
}

const editor = await session(users.editor);
const admin = await session(users.admin);
let p = editor.page;

// --- the editor cannot touch live pages ---
const spa = map.dayspa.en;
const liveData = meta(spa, "_elementor_data");
await p.goto(`${base}/wp-admin/edit.php?post_type=page&lang=en`);
await p.locator(`#post-${spa}`).hover();
check("no Edit or Elementor link on a published page", (await p.locator(`#post-${spa} .row-actions a[href*="action=edit"], #post-${spa} .row-actions a[href*="action=elementor"]`).count()) === 0);
await shot(p, "editor-pages");
const denied = await p.goto(`${base}/wp-admin/post.php?post=${spa}&action=elementor`);
check("opening a live page in Elementor by address is refused", denied.status() === 403 || (await p.content()).match(/not allowed|Sorry/i) !== null);
const menus = await p.goto(`${base}/wp-admin/nav-menus.php`);
check("menus are closed to the editor", menus.status() === 403);
const settings = await p.goto(`${base}/wp-admin/options-general.php`);
check("settings are closed to the editor", settings.status() === 403);
const noNonce = await p.goto(`${base}/wp-admin/admin-post.php?action=hc_review_create&post=${spa}`);
check("a forged link (no nonce) does nothing", noNonce.status() === 403);

// --- prepare, edit in Elementor, send for review ---
const copy = await prepare(p, spa);
check("a copy was made", copy > 0);
await shot(p, "editor-prepared");
await openElementor(p, copy);
await shot(p, "editor-elementor");
await p.evaluate(async () => {
  let target;
  const walk = (c) => { if (!target && c.model.get("widgetType") === "text-editor") target = c; Array.from(c.children ?? []).forEach(walk); };
  walk(elementor.getPreviewContainer());
  await $e.run("document/elements/settings", { container: target, settings: { editor: "<p>Text prepared by the editor</p>" } });
  await $e.run("document/save/pending");
});
await p.waitForTimeout(5000);
check("the change is saved in the copy", meta(copy, "_elementor_data").includes("Text prepared by the editor"));
check("the copy waits for review", status(copy) === "pending");
check("the live page is unchanged", meta(spa, "_elementor_data") === liveData);
check("the copy kept its SVG icons", (meta(copy, "_elementor_data").match(/<svg/g) ?? []).length === (liveData.match(/<svg/g) ?? []).length);

// --- SEO and alt texts on the copy ---
await p.goto(`${base}/wp-admin/edit.php?post_type=page&page=hc-seo&post=${copy}`);
await p.fill("#hc-title", "Central Day Spa u Sarajevu | Hotel Central");
await p.fill("#hc-description", "Masaže, sauna i tretmani lica u centru Sarajeva.");
const altInput = p.locator('input[name^="alts["]').first();
const photo = Number((await altInput.getAttribute("name")).match(/\d+/)[0]);
const oldAlt = meta(photo, "_wp_attachment_image_alt");
await altInput.fill("A guest in a spa robe by the treatment room");
await shot(p, "editor-seo", { fullPage: false });
await p.getByRole("button", { name: "Sačuvaj" }).click();
await p.waitForURL(/saved=1/);
check("the live alt text waits for approval", meta(photo, "_wp_attachment_image_alt") === oldAlt);

// --- the administrator publishes ---
p = admin.page;
await p.goto(`${base}/wp-admin/index.php`);
check("the administrator is told something is waiting", await p.getByText("Izmjene koje čekaju odobrenje").isVisible());
await p.goto(`${base}/wp-admin/edit.php?post_type=page&post_status=pending`);
await p.locator(`#post-${copy}`).hover();
await shot(p, "admin-pending");
await p.locator(`#post-${copy}`).getByRole("link", { name: "Objavi izmjene" }).click();
await p.waitForURL(/hc_notice=publish/);
const visitor = await session(null);
await visitor.page.goto(url(spa), { waitUntil: "networkidle" });
const html = await visitor.page.content();
check("visitors see the published text", html.includes("Text prepared by the editor"));
check("visitors get the new title", (await visitor.page.title()) === "Central Day Spa u Sarajevu | Hotel Central");
check("visitors get the new description", (await visitor.page.locator('meta[name="description"]').getAttribute("content")) === "Masaže, sauna i tretmani lica u centru Sarajeva.");
check("the alt text is applied", meta(photo, "_wp_attachment_image_alt") === "A guest in a spa robe by the treatment room");

// --- café menu ---
const cafe = map.cafe.en;
const cafeCopy = await prepare(editor.page, cafe);
await openElementor(editor.page, cafeCopy);
await editor.page.evaluate(async () => {
  const root = elementor.getPreviewContainer();
  const section = await $e.run("document/elements/create", { container: root, model: { elType: "container" }, options: { at: 2 } });
  const widget = await $e.run("document/elements/create", { container: section, model: { elType: "widget", widgetType: "hc_cafe_menu" } });
  const rows = [
    ["category", "Coffee", "", ""], ["item", "Espresso", "2,50", ""], ["item", "Bosnian coffee", "3", "Served in a džezva, with rahat lokum."],
    ["category", "Sweets", "", ""], ["item", "Baklava", "4,50", ""], ["item", "Cake of the day", "po upitu", ""],
  ];
  for (const [kind, name, price, description] of rows) {
    await $e.run("document/repeater/insert", { container: widget, name: "hc_rows", model: { kind, name, price, description } });
  }
});
await editor.page.waitForTimeout(3000);
await editor.page.evaluate(() => {
  let widget;
  const walk = (c) => { if (c.model.get("widgetType") === "hc_cafe_menu") widget = c; Array.from(c.children ?? []).forEach(walk); };
  walk(elementor.getPreviewContainer());
  $e.run("document/elements/select", { container: widget });
  widget.view.el.scrollIntoView({ block: "center" });
});
await editor.page.waitForTimeout(2000);
await shot(editor.page, "editor-cafe-menu");
await editor.page.evaluate(() => $e.run("document/save/pending"));
await editor.page.waitForTimeout(5000);
await visitor.page.goto(url(cafe), { waitUntil: "networkidle" });
check("the café menu is not public before approval", (await visitor.page.locator(".hc-cafe-menu").count()) === 0);
p = admin.page;
await p.goto(`${base}/wp-admin/edit.php?post_type=page&post_status=pending`);
await p.locator(`#post-${cafeCopy}`).hover();
await p.locator(`#post-${cafeCopy}`).getByRole("link", { name: "Objavi izmjene" }).click();
await p.waitForURL(/hc_notice=publish/);
for (const [name, viewport] of [["desktop", { width: 1280, height: 850 }], ["mobile", { width: 390, height: 844 }]]) {
  await visitor.page.setViewportSize(viewport);
  await visitor.page.goto(url(cafe), { waitUntil: "networkidle" });
  const menu = visitor.page.locator(".hc-cafe-menu");
  await menu.scrollIntoViewIfNeeded();
  await visitor.page.waitForTimeout(1200);
  check(`café menu visible on ${name}`, await menu.isVisible());
  check(`no sideways scrolling on ${name}`, await visitor.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  const gap = await menu.evaluate((m) => { const r = m.querySelector(".hc-cafe-menu__item").getBoundingClientRect(); const h = m.querySelector(".hc-cafe-menu__category").getBoundingClientRect(); return { side: Math.min(r.left, window.innerWidth - r.right), top: h.top - m.getBoundingClientRect().top }; });
  check(`café menu keeps a margin on ${name} (${JSON.stringify(gap)})`, gap.side >= 16 && gap.top >= 32);
  await shot(visitor.page, `public-cafe-${name}`);
}
const axeMenu = await axe(visitor.page, ".hc-cafe-menu");
check(`café menu has no accessibility violations: ${axeMenu}`, axeMenu.length === 0);

// --- cookie consent ---
const external = [];
const fresh = await session(null, { width: 390, height: 844 });
await fresh.context.route(/googletagmanager|google-analytics/, (r) => { external.push(r.request().url()); r.abort(); });
await fresh.page.goto(`${base}/`, { waitUntil: "networkidle" });
check("no banner without a measurement ID", (await fresh.page.locator("#hc-consent").count()) === 0);
wp("option", "update", "hc_ga4_id", "G-E2ETEST123");
await fresh.page.goto(`${base}/`, { waitUntil: "networkidle" });
const banner = fresh.page.locator("#hc-consent");
check("banner is shown", await banner.isVisible());
check("nothing is sent to Google before a choice", external.length === 0);
await shot(fresh.page, "public-consent-mobile");
const axeBanner = await axe(fresh.page, "#hc-consent");
check(`banner has no accessibility violations: ${axeBanner}`, axeBanner.length === 0);
await banner.getByRole("button", { name: "Reject" }).click();
await fresh.page.reload({ waitUntil: "networkidle" });
check("after refusing: no banner, nothing sent", !(await banner.isVisible()) && external.length === 0);
await fresh.page.locator("#hc-consent-open").click();
await banner.getByRole("button", { name: "Accept" }).click();
await fresh.page.waitForTimeout(1000);
check("after accepting, Google's script is requested", external.some((u) => u.includes("gtag/js?id=G-E2ETEST123")));
await fresh.page.evaluate(() => { document.cookie = "_ga=GA1.1.test; path=/"; });
await fresh.page.locator("#hc-consent-open").click();
await banner.getByRole("button", { name: "Reject" }).click();
check("withdrawing removes the Google cookie", !(await fresh.page.evaluate(() => document.cookie)).includes("_ga="));
const before = external.length;
await fresh.page.reload({ waitUntil: "networkidle" });
check("after withdrawing nothing more is sent", external.length === before);
await fresh.page.goto(`${base}/bs/pocetna/`, { waitUntil: "networkidle" });
await fresh.page.evaluate(() => localStorage.clear());
await fresh.page.reload({ waitUntil: "networkidle" });
check("the banner is Bosnian on Bosnian pages", (await banner.innerText()).includes("Prihvatam"));
wp("option", "delete", "hc_ga4_id");

// --- password reset ---
const reset = await session(null);
await reset.page.goto(`${base}/wp-login.php?action=lostpassword`);
await reset.page.fill("#user_login", `${users.editor.login}@example.invalid`);
await Promise.all([reset.page.waitForURL(/checkemail/), reset.page.click("#wp-submit")]);
const mail = JSON.parse(docker("exec", container, "cat", "/tmp/hc-mail-full.json"));
const link = mail.message.match(/https?:\/\/\S+action=rp\S+?(?=[\s>]|$)/)?.[0];
check("the reset email goes to the account and carries a link", String(mail.to).includes(users.editor.login) && Boolean(link));
await reset.page.goto(link, { waitUntil: "networkidle" });
const newPass = randomBytes(18).toString("base64url");
// WordPress fills in a suggested password after loading; type over it only once that has happened.
await reset.page.waitForFunction(() => document.querySelector("#pass1")?.value.length > 0);
await reset.page.fill("#pass1", newPass);
await Promise.all([reset.page.waitForURL(/action=(resetpass|rp)/), reset.page.click("#wp-submit")]);
await reset.page.waitForLoadState("networkidle");
check("the new password is accepted", /password has been reset/i.test(await reset.page.content()));
await reset.page.goto(link);
check("the link works only once", /invalid|expired/i.test(await reset.page.content()));
for (const [label, pass, works] of [["old password no longer works", users.editor.pass, false], ["new password signs in", newPass, true]]) {
  const s = await session(null);
  await s.page.goto(`${base}/wp-login.php`);
  await s.page.fill("#user_login", users.editor.login);
  await s.page.fill("#user_pass", pass);
  await s.page.click("#wp-submit");
  await s.page.waitForLoadState("networkidle");
  check(label, /wp-admin/.test(s.page.url()) === works);
  await s.context.close();
}

await browser.close();
for (const u of Object.values(users)) wp("user", "delete", u.login, "--yes");
docker("exec", container, "rm", "-f", "/var/www/html/wp-content/mu-plugins/qa-mail-capture.php", "/tmp/hc-mail-full.json");
console.log(`passed ${passed}, failed ${failed.length}`);
failed.forEach((f) => console.log(`FAIL ${f}`));
process.exit(failed.length ? 1 : 0);
