import { afterEach, describe, expect, it, vi } from "vitest";

const load = async (env: Record<string, string | undefined>) => {
  vi.resetModules();
  for (const k of ["NEXT_PUBLIC_SITE_URL", "VERCEL_ENV", "VERCEL_URL", "VERCEL_PROJECT_PRODUCTION_URL"]) vi.stubEnv(k, env[k] as string);
  return import("@/lib/site");
};

afterEach(() => vi.unstubAllEnvs());

describe("site origin and indexing", () => {
  it("demo (*.vercel.app production deployment without the variable) is noindex, on its own origin", async () => {
    const s = await load({ VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "hotel-central-pi.vercel.app" });
    expect(s.indexable).toBe(false);
    expect(s.siteUrl).toBe("https://hotel-central-pi.vercel.app");
  });

  it("a preview stays noindex on its own origin even when the official domain is set for every environment", async () => {
    const s = await load({ NEXT_PUBLIC_SITE_URL: "https://www.hotelcentral.ba", VERCEL_ENV: "preview", VERCEL_URL: "hotel-central-git-x.vercel.app" });
    expect(s.indexable).toBe(false);
    expect(s.siteUrl).toBe("https://hotel-central-git-x.vercel.app");
  });

  it("production with the official domain is indexable and uses it for canonical, sitemap and robots", async () => {
    const s = await load({ NEXT_PUBLIC_SITE_URL: "https://www.hotelcentral.ba/", VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "hotel-central-pi.vercel.app" });
    expect(s.indexable).toBe(true);
    expect(s.siteUrl).toBe("https://www.hotelcentral.ba");
    const robots = (await import("@/app/robots")).default();
    expect(robots).toEqual({ rules: { userAgent: "*", allow: "/" }, sitemap: "https://www.hotelcentral.ba/sitemap.xml" });
  });

  it("robots.txt disallows everything when not indexable", async () => {
    await load({ VERCEL_ENV: "preview", VERCEL_URL: "p.vercel.app" });
    expect((await import("@/app/robots")).default()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });
});
