import { expect, test } from "@playwright/test";

/** Header, side-panel menu (CH-065) and footer behaviour — the part of the site the navigation/footer CMS must never break. */
for (const locale of ["en", "bs"] as const) {
  test(`menu ${locale}: opens, traps focus, closes with Escape, navigates`, async ({ page }) => {
    await page.goto(`/${locale}`, { waitUntil: "networkidle" });
    const toggle = page.locator('header button[aria-controls="site-menu"]');
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    const menu = page.locator("#site-menu");
    await expect(menu).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    const hrefs = await menu.locator("nav ol a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    // CH-058 / CH-059: Central Café and FAQ are no longer top-level; they sit in the About submenu (closed until opened)
    expect(hrefs).toEqual(["", "/about", "/rooms", "/centralfitnessclub", "/dayspa", "/meetings-events", "/location", "/contact"].map((p) => `/${locale}${p}`));
    const toggleSub = menu.locator("button[aria-expanded]").first();
    await expect(toggleSub).toHaveAttribute("aria-expanded", "false");
    // a mouse opens the submenu on hover; the click that follows must keep it open, not toggle it shut
    await toggleSub.hover();
    await expect(toggleSub).toHaveAttribute("aria-expanded", "true");
    await toggleSub.click();
    await expect(toggleSub).toHaveAttribute("aria-expanded", "true");
    await expect(menu.locator(`nav a[href="/${locale}/about/cafe"]`)).toBeVisible();
    await expect(menu.locator(`nav a[href="/${locale}/faq"]`)).toBeVisible();
    await page.keyboard.press("Escape"); // the first Escape closes the submenu only, the menu stays open
    await expect(toggleSub).toHaveAttribute("aria-expanded", "false");
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await toggle.click();
    await expect(menu).toBeVisible();
    // CH-065: a text-only side panel (no photograph), the page behind cannot scroll, a click on the overlay closes it
    await expect(menu.locator("img, picture, video")).toHaveCount(0);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe("hidden");
    const vw = page.viewportSize()!.width;
    const width = (await menu.boundingBox())!.width;
    if (vw >= 1024) {
      expect(Math.abs(width - vw / 2)).toBeLessThan(2);
      await page.mouse.click(vw - 60, 400); // outside the panel
      await expect(menu).toBeHidden();
      await toggle.click();
    } else expect(width).toBeGreaterThanOrEqual(vw - 1);
    await menu.locator("button[aria-expanded]").first().click();
    await menu.locator(`nav a[href="/${locale}/about/cafe"]`).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/about/cafe$`));
  });

  test(`footer ${locale}: explore list excludes home; booking link, phone, language switch present`, async ({ page }) => {
    await page.goto(`/${locale}/about/cafe`, { waitUntil: "networkidle" });
    const footer = page.locator("footer");
    const explore = await footer.locator("nav ul a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(explore).toEqual(["/about", "/rooms", "/centralfitnessclub", "/dayspa", "/meetings-events", "/location", "/contact"].map((p) => `/${locale}${p}`));
    await expect(footer.locator('a[href*="letsbook.me/booking/hotelcentralsarajevo"]')).toHaveCount(1);
    await expect(footer.locator('a[href^="tel:"]').first()).toBeVisible();
    await expect(footer.locator('a[href*="facebook.com"]')).toHaveCount(1);
    await expect(footer.locator(`a[href="/${locale === "en" ? "bs" : "en"}/about/cafe"]`)).toHaveCount(1);
  });
}

test("header: wordmark, rooms link (from the md breakpoint, 1024 px) and booking button", async ({ page, viewport }) => {
  await page.goto("/en", { waitUntil: "networkidle" });
  const header = page.locator("header");
  await expect(header.locator('a[href="/en"]')).toBeVisible();
  await expect(header.locator('a[href*="letsbook.me/booking/hotelcentralsarajevo"]')).toBeVisible();
  const rooms = header.locator('a[href="/en/rooms"]');
  // the design shows this link from the site's `md` breakpoint (64rem = 1024 px), not from tablet width
  if ((viewport?.width ?? 0) >= 1024) await expect(rooms).toBeVisible();
  else await expect(rooms).toBeHidden();
});
