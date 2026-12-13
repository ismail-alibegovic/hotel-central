import { expect, chromium } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const base = new URL(process.env.HC_CANDIDATE_URL ?? "http://127.0.0.1:9410");
if (base.hostname !== "127.0.0.1") throw new Error("This edit-and-restore test requires the loopback-only QA install");
if (!process.env.HC_EDITOR_PASSWORD_FILE) throw new Error("Pass the path to the disposable editor password file");
const output = resolve(process.env.HC_QA_OUTPUT ?? "../hc-editor");
await mkdir(output, { recursive: true });

const browser = await chromium.launch();
const editor = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await editor.addLocatorHandler(
  editor.getByRole("dialog").filter({ hasText: /angie/i }),
  async () => editor.keyboard.press("Escape"),
);
const visitor = await browser.newPage();
const checks = [];
const pauseExternal = (route) => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort();
await editor.route(/.*/, pauseExternal);
await visitor.route(/.*/, pauseExternal);
const home = new URL("/", base).href;

async function update(control, value, verify) {
  await control.fill(value);
  await control.press("Tab");
  const publish = editor.locator("#elementor-panel-saver-button-publish, [data-testid=editor-top-bar-publish-button], [data-testid=editor-top-bar-save-button]").filter({ visible: true }).first();
  if (await publish.count()) await publish.click();
  else await editor.getByRole("button", { name: /^(publish|update|save)$/i }).first().click();
  await expect.poll(async () => {
    await visitor.goto(home, { waitUntil: "domcontentloaded" });
    return verify();
  }, { timeout: 25000 }).toBe(true);
}
try {
  await visitor.goto(home, { waitUntil: "domcontentloaded" });
  const homeId = await visitor.locator("[data-elementor-type='wp-page']").first().getAttribute("data-elementor-id");
  expect(homeId).toMatch(/^\d+$/);

  await editor.goto(new URL("/wp-login.php", base).href);
  await editor.locator("#user_login").fill(process.env.HC_EDITOR_USER ?? "localqa");
  await editor.locator("#user_pass").fill((await readFile(process.env.HC_EDITOR_PASSWORD_FILE, "utf8")).trim());
  await editor.locator("#wp-submit").click();
  await editor.waitForURL("**/wp-admin/**");
  await editor.goto(new URL(`/wp-admin/post.php?post=${homeId}&action=elementor`, base).href, { waitUntil: "domcontentloaded" });

  const preview = editor.frameLocator("#elementor-preview-iframe");
  const booking = preview.locator('[data-widget_type="hc_bookingbar.default"]');
  await booking.waitFor({ timeout: 30000 });
  const pencil = booking.locator(":scope > .elementor-element-overlay .elementor-editor-element-edit");
  await expect(pencil).toHaveCount(1);
  await pencil.evaluate((element) => element.click());
  const field = editor.locator('[data-setting="hc_go"]');
  await expect(field).toBeVisible({ timeout: 20000 });
  const original = await field.inputValue();
  expect(original).toBeTruthy();

  try {
    const replacement = "Check availability — local editor QA";
    const rendered = visitor.locator('[data-island="BookingBar"]');
    const verify = async (label) => {
      await rendered.locator("button").first().waitFor({ timeout: 6000 });
      return (await rendered.textContent())?.includes(label) ?? false;
    };
    await update(field, replacement, () => verify(replacement));
    checks.push({ name: "Booking CTA edited, saved and visible to visitor", status: "pass" });
    await editor.screenshot({ path: resolve(output, "elementor-booking-controls.png") });
    await visitor.screenshot({ path: resolve(output, "booking-edit-saved.png") });
    await update(field, original, () => verify(original));
    checks.push({ name: "Original copy restored through Elementor", status: "pass" });
  } catch (error) {
    if (await field.inputValue() !== original) {
      await field.fill(original);
      await field.press("Tab");
    }
    throw error;
  }
} catch (error) {
  checks.push({ name: "Elementor edit and restore", status: "fail", error: String(error) });
  const widget = await editor.locator("#elementor-panel").count();
  if (widget) await editor.screenshot({ path: resolve(output, "elementor-editor-diagnostic.png") });
  process.exitCode = 1;
} finally {
  await browser.close();
  await writeFile(resolve(output, "editor-results.json"), JSON.stringify(checks, null, 2) + "\n");
}
