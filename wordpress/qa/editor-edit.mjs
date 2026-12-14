// Editing by hand in Elementor, as an administrator and as a Hotel Editor: click a part in the preview, change it in the
// panel, and see it at once. Nothing is published: the administrator's changes are thrown away, the editor works on a draft
// copy (delete it afterwards). Loopback QA install only; HC_PASSWORD_FILE and HC_EDITOR_FILE (user:password) are required.
import { expect, chromium } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";

const base = process.env.HC_CANDIDATE_URL ?? "http://127.0.0.1:9410";
if (new URL(base).hostname !== "127.0.0.1") throw new Error("Loopback QA install only");
const shots = process.env.HC_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const admin = ["localqa", (await readFile(process.env.HC_PASSWORD_FILE, "utf8")).trim()];
const [editorUser, editorPass] = (await readFile(process.env.HC_EDITOR_FILE, "utf8")).trim().split(":");

const browser = await chromium.launch({ channel: "chrome" });
let failures = 0;
const check = async (name, run) => {
  try {
    await run();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures++;
    console.log(`FAIL ${name}: ${String(error).split("\n").slice(0, 3).join(" | ")}`);
  }
};

async function session([user, pass]) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.route(/.*/, (r) => (new URL(r.request().url()).origin === new URL(base).origin ? r.continue() : r.abort()));
  const page = await context.newPage();
  await page.addLocatorHandler(page.getByRole("dialog").filter({ hasText: /angie/i }), async () => page.keyboard.press("Escape"));
  await page.goto(`${base}/wp-login.php`);
  await page.locator("#user_login").fill(user);
  await page.locator("#user_pass").fill(pass);
  await page.locator("#wp-submit").click();
  await page.waitForURL("**/wp-admin/**");
  return page;
}

async function open(page, id) {
  await page.goto(`${base}/wp-admin/post.php?post=${id}&action=elementor`, { waitUntil: "domcontentloaded" });
  const frame = await (await page.waitForSelector("#elementor-preview-iframe", { timeout: 60000 })).contentFrame();
  await frame.locator("body.elementor-editor-active").waitFor({ timeout: 60000 });
  await page.locator("#elementor-loading").waitFor({ state: "hidden", timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(2000);
  return page.frameLocator("#elementor-preview-iframe");
}

/** Visible to a person: on screen in the preview and not faded, hidden or cut off. */
async function seen(locator) {
  await locator.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      locator.evaluate((el) => {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return "no size";
        const hit = document.elementFromPoint(r.left + Math.min(r.width / 2, 40), r.top + Math.min(r.height / 2, 10));
        for (let e = el; e; e = e.parentElement) {
          const s = getComputedStyle(e);
          if (+s.opacity < 0.05 || s.visibility === "hidden") return "faded or hidden";
        }
        return hit ? "" : "off screen";
      }), { timeout: 15000 })
    .toBe("");
}

async function changeText(page, preview, selector, text) {
  const widget = preview.locator(selector).first();
  const part = widget.locator(".body-copy").first();
  await seen(part);
  // The click a person makes: on the words themselves.
  await part.click({ force: false, timeout: 10000 });
  const code = page.locator("#elementor-panel .switch-html, #elementor-panel button.switch-html").first();
  await code.click({ timeout: 10000 });
  const area = page.locator("#elementor-panel textarea.wp-editor-area").first();
  const old = await area.inputValue();
  // Typed by hand: Elementor follows the keys, not a value set from outside.
  await area.click();
  await area.press("ControlOrMeta+a");
  await area.pressSequentially(old.replace(/>([^<>]{12,})</, `>${text}<`), { delay: 2 });
  const changed = preview.getByText(text).first();
  await seen(changed);
}

async function changePhoto(page, preview) {
  const widget = preview.locator(".elementor-widget-image.hc-img").filter({ has: preview.locator("img.object-cover") }).first();
  const img = widget.locator("img").first();
  await img.scrollIntoViewIfNeeded();
  const before = await img.getAttribute("src");
  // Click the photo itself, then choose another through Elementor's own control.
  // An empty part of the photo: where a title lies over it, the click is for the title.
  await img.click({ position: { x: 60, y: 200 }, timeout: 10000 });
  await page.locator("#elementor-panel .elementor-control-media__preview").first().click({ force: true });
  const modal = page.locator(".media-modal:visible");
  await modal.getByRole("tab", { name: "Media Library" }).click();
  const tiles = modal.locator("li.attachment");
  await tiles.first().waitFor();
  const other = tiles.nth(5);
  await other.click();
  await modal.locator(".media-button-select").click();
  await expect.poll(() => img.getAttribute("src"), { timeout: 20000 }).not.toBe(before);
  await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth > 0 && i.getBoundingClientRect().height > 40), { timeout: 20000 }).toBe(true);
  await seen(img);
}

const text = ".elementor-widget-text-editor.hc-c:has(.body-copy)";
const rooms = "120";

const adminPage = await session(admin);
let preview;
await check("administrator: a text is changed and seen at once (Rooms)", async () => {
  preview = await open(adminPage, rooms);
  await changeText(adminPage, preview, text, "Proba administratora: ovaj tekst se odmah vidi");
  if (shots) await adminPage.screenshot({ path: `${shots}/admin-text.png` });
});
await check("administrator: a photo is changed and seen at once (Rooms)", async () => {
  preview = await open(adminPage, rooms);
  await changePhoto(adminPage, preview);
  if (shots) await adminPage.screenshot({ path: `${shots}/admin-photo.png` });
});
await check("administrator: a room in the home page carousel keeps showing after an edit", async () => {
  preview = await open(adminPage, "112");
  const carousel = preview.locator('[data-widget_type^="hc_rooms"], [data-widget_type*="carousel"]').first();
  const part = carousel.locator("p:visible").first();
  await part.click({ timeout: 20000 });
  const field = adminPage.locator("#elementor-panel input[type=text][data-setting]").first();
  await field.fill("Proba karusela");
  await seen(preview.getByText("Proba karusela").filter({ visible: true }).first());
  if (shots) await adminPage.screenshot({ path: `${shots}/admin-carousel.png` });
});

const editorPage = await session([editorUser, editorPass]);
let copy;
await check("Hotel Editor: prepares a copy from the page list", async () => {
  await editorPage.goto(`${base}/wp-admin/edit.php?post_type=page&lang=en`);
  const row = editorPage.locator(`#post-${rooms}`);
  await row.hover();
  await row.getByRole("link", { name: "Pripremi izmjene" }).click();
  await editorPage.waitForLoadState();
  const link = editorPage.locator("#the-list tr").filter({ hasText: "priprema" }).first();
  copy = (await link.getAttribute("id", { timeout: 10000 })).replace("post-", "");
});
await check("Hotel Editor: every part of the copy is shown, text is changed and seen at once", async () => {
  preview = await open(editorPage, copy);
  await seen(preview.locator(".hc-a-fade").first());
  await changeText(editorPage, preview, text, "Proba urednika: ovaj tekst se odmah vidi");
  if (shots) await editorPage.screenshot({ path: `${shots}/editor-text.png` });
});
await check("Hotel Editor: a photo is changed and seen at once", async () => {
  preview = await open(editorPage, copy);
  await changePhoto(editorPage, preview);
  if (shots) await editorPage.screenshot({ path: `${shots}/editor-photo.png` });
});

await browser.close();
console.log(`${failures} failed`);
process.exit(failures ? 1 : 0);
