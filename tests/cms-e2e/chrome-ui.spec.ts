import { expect, request as pwRequest, test, type Page } from "@playwright/test";
import { clickSave } from "./clickSave";

/** Navigation + footer in the admin UI (390 px and 1440 px) and the result on the public site, including the mobile menu. */
const base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3200";
const ADMIN = { email: process.env.SEED_ADMIN_EMAIL!, password: process.env.SEED_ADMIN_PASSWORD! };
const EDITOR = { email: `chrome-ui-editor-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.test`, password: process.env.E2E_EDITOR_PASSWORD! };

async function uiLogin(page: Page, who: { email: string; password: string }) {
  await page.goto("/admin/login");
  await page.locator("#field-email").fill(who.email);
  await page.locator("#field-password").fill(who.password);
  await page.locator('form button[type="submit"]').click();
  await expect(page).not.toHaveURL(/\/login/);
}

test.beforeAll(async () => {
  const anon = await pwRequest.newContext({ baseURL: base });
  const token = (await (await anon.post("/api/users/login", { data: ADMIN })).json()).token;
  const api = await pwRequest.newContext({ baseURL: base, extraHTTPHeaders: { Origin: base, Authorization: `JWT ${token}`, Connection: "close" } });
  await api.post("/api/users", { data: EDITOR });
  await api.delete("/api/payload-locked-documents?where[id][exists]=true");
});

/** Wait for the real global save round-trip (autosave excluded) and retry the click until it goes out. */
async function saveGlobal(page: Page, selector: string) {
  // Rarely (about 1 in 25 runs) Payload's admin ignores the click on Publish after an autosave has fired, with no request and no
  // message. The autosaved draft is intact, so, like an administrator would, reload and publish again.
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await expect(page.locator(selector)).toBeEnabled();
      const [res] = await Promise.all([
        page.waitForResponse((r) => /\/api\/globals\/(navigation|footer)/.test(r.url()) && r.request().method() === "POST" && !r.url().includes("autosave=true"), { timeout: 6000 }),
        clickSave(page, selector),
      ]);
      expect(res.status()).toBe(200);
      return;
    } catch (err) {
      if (attempt === 3) throw err;
      await page.reload();
    }
  }
}

test("admin edits the Bosnian menu wording in the browser; the public Bosnian site changes, English does not", async ({ page, request }) => {
  test.setTimeout(90_000); // a click can land during an autosave re-render and has to be retried
  const stamp = `UIMeni${Date.now()}`;
  await uiLogin(page, ADMIN);
  await page.goto("/admin/globals/navigation?locale=bs");
  const field = page.locator("#field-menuLabel");
  await expect(field).toBeVisible();
  const original = await field.inputValue();
  await field.fill(stamp);
  await saveGlobal(page, "#action-save");
  expect(await (await request.get("/bs/about/cafe")).text()).toContain(stamp);
  expect(await (await request.get("/en/about/cafe")).text()).not.toContain(stamp);

  await field.fill(original);
  await saveGlobal(page, "#action-save");
  expect(await (await request.get("/bs/about/cafe")).text()).not.toContain(stamp);
});

test("editor saves a draft in the browser and is not offered Publish; the public site is untouched", async ({ page, request }) => {
  const draft = `UIDraft${Date.now()}`;
  await uiLogin(page, EDITOR);
  await page.goto("/admin/globals/footer?locale=en");
  const field = page.locator("#field-credits");
  await expect(field).toBeVisible();
  await field.fill(draft);
  await expect(async () => {
    const write = page.waitForResponse((r) => /\/api\/globals\/footer/.test(r.url()) && r.request().method() === "POST" && r.url().includes("draft=true"), { timeout: 8000 });
    await page.locator("#action-save-draft").click({ timeout: 5000 }).catch(() => undefined);
    expect((await write).status()).toBe(200);
  }).toPass({ timeout: 45000 });
  expect(await (await request.get("/en")).text()).not.toContain(draft);

  // Editors are not offered Publish / Unpublish at all (the server would refuse them anyway: see chrome-api.spec.ts).
  await expect(page.locator("#action-save")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /unpublish/i })).toHaveCount(0);
  await expect(page.locator("#action-save-draft")).toBeVisible();
  expect(await (await request.get("/en")).text()).not.toContain(draft);
});

test.describe("public menu behaviour with the CMS on", () => {
  test("the full-screen menu opens, lists every page, closes with Escape and on navigation", async ({ page }) => {
    await page.goto("/en", { waitUntil: "networkidle" });
    const toggle = page.locator('header button[aria-controls="site-menu"]');
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    const menu = page.locator("#site-menu");
    await expect(menu).toBeVisible();
    // eight top-level entries; Central Café and FAQ sit in the About submenu (CH-058 / CH-059)
    await expect(menu.locator("nav ol a")).toHaveCount(8);
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await toggle.click();
    await menu.locator("button[aria-expanded]").first().click();
    await menu.locator('nav a[href="/en/about/cafe"]').click();
    await expect(page).toHaveURL(/\/en\/about\/cafe$/);
    await expect(page.locator("#site-menu")).toHaveCount(0);
  });

  test("a changed menu entry appears in the mobile/desktop menu and keeps its link", async ({ page }) => {
    const ctx = await pwRequest.newContext({ baseURL: base });
    const token = (await (await ctx.post("/api/users/login", { data: ADMIN })).json()).token;
    const api = await pwRequest.newContext({ baseURL: base, extraHTTPHeaders: { Origin: base, Authorization: `JWT ${token}`, Connection: "close" } });
    const nav = await (await api.get("/api/globals/navigation?locale=en&draft=true&depth=0")).json();
    const stamp = `Wellness${Date.now()}`;
    const items = nav.items.map((r: { path: string; label: string }) => (r.path === "/about/cafe" ? { ...r, label: stamp } : r));
    expect((await api.post("/api/globals/navigation?locale=en", { data: { items, _status: "published" } })).status()).toBe(200);
    try {
      await page.goto("/en/contact", { waitUntil: "networkidle" });
      await page.locator('header button[aria-controls="site-menu"]').click();
      await page.locator("#site-menu button[aria-expanded]").first().click(); // the café is in the About submenu
      await expect(page.locator('#site-menu nav a[href="/en/about/cafe"]')).toContainText(stamp);
    } finally {
      await api.post("/api/globals/navigation?locale=en", { data: { items: nav.items, _status: "published" } });
    }
  });
});
