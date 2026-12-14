// Changes every control of the four Hotel Central widgets through the Elementor editor, in both languages, plus a
// repeater row, a photo and a formatted text widget, then checks what a visitor gets. It does not restore anything:
// run it on a disposable install and import again afterwards.
import { expect, chromium } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const base = new URL(process.env.HC_CANDIDATE_URL ?? "http://127.0.0.1:9410");
if (base.hostname !== "127.0.0.1") throw new Error("This editing test requires the loopback-only QA install");
if (!process.env.HC_EDITOR_PASSWORD_FILE) throw new Error("Pass the path to the disposable editor password file");
const output = resolve(process.env.HC_QA_OUTPUT ?? "../hc-editor-controls");
await mkdir(output, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await context.route(/.*/, (route) => (new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort()));
const editor = await context.newPage();
// Elementor sometimes opens an advert for another of its products over the editor; staff close it, so does the test.
await editor.addLocatorHandler(
  editor.getByRole("dialog").filter({ hasText: /angie/i }),
  async () => editor.keyboard.press("Escape"),
);
const guest = await (await browser.newContext()).newPage();
const results = [];
let counter = 0;

async function check(name, action) {
  try {
    const details = await action();
    results.push({ name, status: "pass", ...details });
    console.log("PASS", name, details ? JSON.stringify(details).slice(0, 300) : "");
  } catch (error) {
    results.push({ name, status: "fail", error: String(error).split("\n").slice(0, 8).join("\n") });
    console.log("FAIL", name, String(error).split("\n").slice(0, 8).join("\n"));
    await editor.screenshot({ path: resolve(output, `fail-${results.length}.png`) }).catch(() => {});
  }
}

async function openEditor(pageId) {
  await editor.goto(new URL(`/wp-admin/post.php?post=${pageId}&action=elementor`, base).href, { waitUntil: "domcontentloaded" });
  const preview = editor.frameLocator("#elementor-preview-iframe");
  await preview.locator(".elementor-element").first().waitFor({ timeout: 60000 });
  await editor.waitForTimeout(1500);
  return preview;
}

async function openWidget(widget) {
  // A text widget has no box of its own in the editor (its content sits in the page's layout), so nothing to scroll to.
  const pencil = widget.locator(":scope > .elementor-element-overlay .elementor-editor-element-edit");
  await pencil.evaluate((element) => element.click());
}

async function publish() {
  const saved = editor.waitForResponse((r) => r.url().includes("admin-ajax.php") && (r.request().postData() ?? "").includes("save_builder"), { timeout: 45000 });
  saved.catch(() => {}); // reported by the await below; a failed click must not crash the run
  await editor
    .locator("#elementor-panel-saver-button-publish, [data-testid=editor-top-bar-publish-button], [data-testid=editor-top-bar-save-button]")
    .filter({ visible: true })
    .or(editor.getByRole("button", { name: /^(publish|update|save)$/i }))
    .first()
    .click();
  const answer = await (await saved).json();
  expect(answer.success).toBe(true);
}

/** Every text field visible in the panel gets its own marker; returns the markers by field name. */
async function markVisible(root, markers, prefix) {
  const fields = root.locator('input[type="text"][data-setting], textarea[data-setting], input[type="url"][data-setting]');
  for (let i = 0; i < (await fields.count()); i++) {
    const field = fields.nth(i);
    if (!(await field.isVisible())) continue;
    const name = await field.getAttribute("data-setting");
    if (name?.startsWith("_") || name === "image_x") continue;
    const marker = `QA${String(++counter).padStart(3, "0")}`;
    const value = await field.inputValue();
    const isUrl = (await field.getAttribute("type")) === "url" || /url/i.test(name);
    await field.fill(isUrl ? `${base.origin}/?q=${marker}` : name === "price" ? `99 ${marker}` : value ? `${value} ${marker}` : marker);
    markers[`${prefix}${name}`] = marker;
  }
}

async function markAllSections(markers) {
  const panel = editor.locator("#elementor-panel");
  await panel.locator(".elementor-control-type-section").first().waitFor({ timeout: 30000 });
  const names = await panel.locator(".elementor-control-type-section:visible").evaluateAll((els) => els.map((el) => [...el.classList].find((c) => c.startsWith("elementor-control-hc_"))).filter(Boolean));
  for (const name of names) {
    const section = panel.locator(`.elementor-control-type-section.${name}`);
    if (!(await section.evaluate((el) => el.classList.contains("e-open") || el.classList.contains("elementor-open")))) await section.click();
    await editor.waitForTimeout(250);
    await markVisible(panel.locator("#elementor-controls"), markers, `${name.replace("elementor-control-", "")}.`);
    const row = panel.locator(".elementor-repeater-row-item-title:visible").first();
    if (await row.count()) {
      await row.click();
      await editor.waitForTimeout(400);
      await markVisible(panel.locator(".elementor-repeater-fields.editable, .elementor-repeater-row-controls.editable").first(), markers, `${name.replace("elementor-control-", "")}.row.`);
    }
  }
  return names.length;
}

async function publicHtml(url) {
  const response = await context.request.get(url, { maxRetries: 3 });
  expect(response.status()).toBe(200);
  return response.text();
}

try {
  await editor.goto(new URL("/wp-login.php", base).href);
  await editor.locator("#user_login").fill(process.env.HC_EDITOR_USER ?? "localqa");
  await editor.locator("#user_pass").fill((await readFile(process.env.HC_EDITOR_PASSWORD_FILE, "utf8")).trim());
  await editor.locator("#wp-submit").click();
  await editor.waitForURL("**/wp-admin/**");

  await guest.goto(base.href);
  const routes = await guest.evaluate(() => window.HC.routes);
  const pageId = async (path) => {
    await guest.goto(routes[path]);
    return guest.locator("[data-elementor-type='wp-page']").first().getAttribute("data-elementor-id");
  };

  const widgets = [
    ["", "hc_bookingbar"],
    ["", "hc_roomcarousel"],
    ["/dayspa", "hc_pricelist"],
    ["/meetings-events", "hc_eventenquiry"],
  ];
  for (const language of ["en", "bs"]) {
    for (const [path, type] of widgets) {
      await check(`${type} ${language}: every text control reaches the public page`, async () => {
        const id = await pageId(`/${language}${path}`);
        const preview = await openEditor(id);
        const widget = preview.locator(`[data-widget_type="${type}.default"]`).first();
        await openWidget(widget);
        const markers = {};
        const sections = await markAllSections(markers);
        expect(Object.keys(markers).length).toBeGreaterThan(0);
        await editor.screenshot({ path: resolve(output, `${type}-${language}.png`) });
        await publish();
        const html = await publicHtml(routes[`/${language}${path}`]);
        const missing = Object.entries(markers).filter(([, marker]) => !html.includes(marker));
        expect(missing.map(([name]) => name)).toEqual([]);
        await guest.goto(routes[`/${language}${path}`]);
        await expect(guest.locator(`[data-island][data-mounted="1"]`).first()).toBeAttached();
        const visible = await guest.locator("body").innerText();
        return { sections, controls: Object.keys(markers).length, visibleAtFirstSight: Object.values(markers).filter((m) => visible.toUpperCase().includes(m)).length };
      });
    }

    await check(`Room photo chosen from the Media Library ${language}`, async () => {
      const id = await pageId(`/${language}`);
      const preview = await openEditor(id);
      await openWidget(preview.locator('[data-widget_type="hc_roomcarousel.default"]').first());
      const panel = editor.locator("#elementor-panel");
      await panel.locator(".elementor-control-type-section.elementor-control-hc_slides").click();
      await panel.locator(".elementor-repeater-row-item-title:visible").first().click();
      await panel.locator(".elementor-control-media__preview:visible").first().click();
      const modal = editor.locator(".media-modal:visible");
      await modal.getByRole("tab", { name: /media library/i }).click();
      const choice = modal.locator("li.attachment").nth(3);
      await choice.click();
      await expect(choice).toHaveAttribute("aria-checked", "true");
      await modal.locator(".media-button-select, .media-button-insert").first().click();
      const chosen = (await panel.locator(".elementor-control-media__preview:visible").first().getAttribute("style")) ?? "";
      const file = chosen.match(/\/([^/"')]+)\.(jpe?g|png|webp)/i)?.[1]?.replace(/-\d+x\d+$/, "");
      expect(file, chosen).toBeTruthy();
      await publish();
      await guest.goto(routes[`/${language}`]);
      await expect(guest.locator('[data-island="RoomCarousel"][data-mounted="1"]')).toBeAttached();
      const image = guest.locator(`[data-island="RoomCarousel"] img[src*="${file}"]`).first();
      await expect(image).toBeAttached();
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
      return { file };
    });

    await check(`Text widget edited in the visual editor keeps its design ${language}`, async () => {
      const id = await pageId(`/${language}/about`);
      const preview = await openEditor(id);
      const widget = preview.locator('[data-widget_type="text-editor.default"]:has(h2)').first();
      const shape = () =>
        guest.evaluate(() => {
          const h = document.querySelector("main h2");
          return [...h.querySelectorAll("*")].map((e) => `${e.tagName}.${[...e.classList].filter((c) => !c.startsWith("hc-in")).join(".")}`);
        });
      await guest.goto(routes[`/${language}/about`]);
      const before = await shape();
      await openWidget(widget);
      const mce = editor.frameLocator("#elementor-controls iframe").locator("body");
      await mce.waitFor({ timeout: 20000 });
      // Click into the heading, go to the end of the line and type, the way a person would.
      await mce.locator("h2 span span span").first().click();
      await editor.keyboard.press("End");
      await editor.keyboard.type("QAX", { delay: 60 });
      await editor.waitForTimeout(800);
      await publish();
      await guest.goto(routes[`/${language}/about`]);
      await expect(guest.locator("main h2").first()).toContainText("QAX");
      expect(await shape()).toEqual(before);
      return { elements: before.length };
    });

    await check(`Café opening hours save without changing the definition list ${language}`, async () => {
      const path = `/${language}/about/cafe`;
      const preview = await openEditor(await pageId(path));
      await openWidget(preview.locator('[data-widget_type="hc_cafe_hours.default"]'));
      const field = editor.locator('input[data-setting="hours_text"]');
      const original = await field.inputValue();
      await field.fill("QA 08:00");
      await field.press("Tab");
      await publish();
      await guest.goto(routes[path]);
      const hours = guest.locator(".elementor-widget-hc_cafe_hours dl > div > dd");
      await expect(hours).toHaveText("QA 08:00");
      await field.fill(original);
      await field.press("Tab");
      await publish();
      await guest.goto(routes[path]);
      await expect(hours).toHaveText(original);
    });
  }

  await check("Phone changed in the Customizer replaces the old number on every public page", async () => {
    await editor.goto(new URL("/wp-admin/customize.php?autofocus[section]=hotel_central", base).href);
    const field = editor.getByRole("textbox", { name: "Main phone (reception)" });
    await field.waitFor({ timeout: 30000 });
    await expect(editor.getByRole("textbox", { name: "Central Fitness Club phone" })).toHaveCount(0);
    const old = await field.inputValue();
    await field.fill("+387 33 000 111");
    const save = editor.locator("#save");
    await expect(save).toBeEnabled();
    await save.click();
    await expect(save).toBeDisabled({ timeout: 30000 });
    await expect.poll(async () => (await publicHtml(routes["/en"])).includes("+387 33 000 111"), { timeout: 30000 }).toBe(true);
    let checked = 0;
    for (const path of ["/en", "/bs", "/en/contact", "/bs/contact", "/en/privacy-policy", "/en/rooms/single-room", "/en/centralfitnessclub", "/bs/centralfitnessclub"]) {
      const html = await publicHtml(routes[path]);
      expect(html.includes(old) || html.includes(old.replace(/ /g, "")), `old number still on ${path}`).toBe(false);
      if (path === "/en" || path === "/bs" || path.endsWith("/contact") || path.endsWith("/centralfitnessclub")) {
        expect(html.includes("+387 33 000 111"), path).toBe(true);
      }
      checked++;
    }
    return { pages: checked };
  });

  for (const language of ["en", "bs"]) {
    await check(`Footer edited in Elementor → Templates ${language}`, async () => {
      await editor.goto(new URL("/wp-admin/edit.php?post_type=elementor_library", base).href);
      const titles = editor.locator("a.row-title").filter({ hasText: /footer|podnožje/i }).filter({ hasText: /hotel/i });
      const all = await titles.evaluateAll((links) => links.map((a) => ({ title: a.textContent, href: a.getAttribute("href") })));
      const chosen = all.find((a) => new RegExp(`\\b${language}\\b`, "i").test(a.title));
      expect(chosen, JSON.stringify(all)).toBeTruthy();
      const id = new URL(chosen.href, base).searchParams.get("post");
      const preview = await openEditor(id);
      await openWidget(preview.locator('[data-widget_type="text-editor.default"]').first());
      const mce = editor.frameLocator("#elementor-controls iframe").locator("body");
      await mce.waitFor({ timeout: 20000 });
      await mce.locator(":scope p, :scope span").first().click();
      await editor.keyboard.press("End");
      await editor.keyboard.type(" QAF", { delay: 60 });
      await editor.waitForTimeout(800);
      await publish();
      expect(await publicHtml(routes[`/${language}`])).toContain("QAF");
      return { template: chosen.title };
    });
  }

  for (const language of ["en", "bs"]) {
    await check(`Menu label changed in Appearance → Menus appears in the header menu ${language}`, async () => {
      await editor.goto(new URL("/wp-admin/nav-menus.php", base).href);
      const option = await editor.locator("#select-menu-to-edit option").filter({ hasText: `Hotel Central — hotel (${language})` }).getAttribute("value");
      await editor.goto(new URL(`/wp-admin/nav-menus.php?action=edit&menu=${option}`, base).href);
      const item = editor.locator("#menu-to-edit .menu-item").nth(1);
      await item.locator("a.item-edit").click();
      await item.locator("input.edit-menu-item-title").fill(`QA Menu ${language}`);
      await editor.locator("#save_menu_footer").click();
      await expect(editor.locator("#message.updated, .notice-success").first()).toBeVisible();
      expect((await publicHtml(routes[`/${language}`])).includes(`QA Menu ${language}`)).toBe(true);
    });
  }
} finally {
  await browser.close();
  await writeFile(resolve(output, "editor-controls-results.json"), JSON.stringify(results, null, 2) + "\n");
}
if (results.some(({ status }) => status !== "pass")) process.exitCode = 1;
