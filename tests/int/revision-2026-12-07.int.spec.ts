/**
 * Client revision of 07.12.2026 (CH-056 – CH-064). Pure content/logic checks: no database needed.
 */
import { describe, expect, it } from "vitest";
import { clubDefaults, spaDefaults } from "@/components/brands/contact";
import { mergeChrome } from "@/cms/chromeMerge";
import { getDictionary } from "@/content/dictionary";
import { faqSections } from "@/content/faq";
import { maps } from "@/content/hotel";
import { rooms } from "@/content/rooms";
import { nestNav } from "@/lib/navTree";
import { parseInline, plainText, toHtml } from "@/lib/inlineLinks";
import type { Navigation } from "@/payload-types";

const L = ["en", "bs"] as const;
const allText = (v: unknown): string => JSON.stringify(v);

describe("CH-056 Central Fitness Club hours", () => {
  it("Monday–Friday 06:00–22:00, Saturday–Sunday 08:00–22:00 (EN and BS)", () => {
    expect(clubDefaults("en").hours[0].rows).toEqual([
      { days: "Monday – Friday", time: "06:00 – 22:00", closed: false },
      { days: "Saturday – Sunday", time: "08:00 – 22:00", closed: false },
    ]);
    expect(clubDefaults("bs").hours[0].rows).toEqual([
      { days: "Ponedjeljak – petak", time: "06:00 – 22:00", closed: false },
      { days: "Subota – nedjelja", time: "08:00 – 22:00", closed: false },
    ]);
  });
});

describe("CH-057 Central Day Spa hours", () => {
  it("every day 10:00–21:00 and never closed on Sunday or Monday", () => {
    expect(spaDefaults("en").hours[0].rows).toEqual([{ days: "Monday – Sunday", time: "10:00 – 21:00", closed: false }]);
    expect(spaDefaults("bs").hours[0].rows).toEqual([{ days: "Ponedjeljak – nedjelja", time: "10:00 – 21:00", closed: false }]);
  });
  it("the FAQ no longer says Tuesday to Saturday, 11:00–20:00 or Sunday/Monday closed", () => {
    for (const l of L) {
      const t = allText(faqSections[l]);
      expect(t).not.toMatch(/11:00\s*(until|do|–|-)\s*20:00|\b20:00\b/);
      expect(t).not.toMatch(/Tuesday to Saturday|od utorka do subote|Sunday, Monday|nedjelja, ponedjeljak|\bzatvoreno\b|\bclosed\b/i);
    }
    expect(allText(faqSections.en)).toContain("every day, Monday to Sunday, from 10:00 until 21:00");
    expect(allText(faqSections.bs)).toContain("od ponedjeljka do nedjelje, u periodu od 10:00 do 21:00");
  });
});

describe("CH-058 / CH-059 About submenu", () => {
  it("Central Café and FAQ are listed under About, in both languages", () => {
    for (const l of L) {
      const tree = nestNav(getDictionary(l).nav.items);
      const about = tree.find((n) => n.href === "/about")!;
      expect(about.children.map((c) => c.href)).toEqual(["/about/cafe", "/faq"]);
      // the café is no longer a top-level entry, and the parent stays a normal link to /about
      expect(tree.map((n) => n.href)).not.toContain("/about/cafe");
      expect(tree.map((n) => n.href)).not.toContain("/faq");
      expect(tree.map((n) => n.href)).toContain("/about");
    }
    expect(getDictionary("en").nav.items.find((i) => i.href === "/faq")?.label).toBe("FAQ");
    expect(getDictionary("bs").nav.items.find((i) => i.href === "/faq")?.label).toBe("Česta pitanja");
  });
  it("a section that is not in the menu leaves its pages top-level; menus never go three levels deep", () => {
    expect(nestNav([{ href: "/", label: "Home" }, { href: "/about/cafe", label: "Café" }]).map((n) => n.href)).toEqual(["/", "/about/cafe"]);
    const deep = nestNav([{ href: "/about", label: "A" }, { href: "/about/cafe", label: "C" }, { href: "/about/cafe/x", label: "X" }]);
    expect(deep.map((n) => n.href)).toEqual(["/about", "/about/cafe/x"]);
  });
  it("a menu saved in the CMS before FAQ existed gets FAQ under About; a hidden or renamed FAQ is left as the editor set it", () => {
    const dict = getDictionary("en");
    const row = (path: string, label: string, visible = true) => ({ path, label, visible, id: path });
    const old = { items: [row("/", "Home"), row("/about", "About us"), row("/about/cafe", "Café"), row("/rooms", "Rooms")] } as unknown as Navigation;
    const merged = mergeChrome("en", dict, old, null).dict.nav.items;
    expect(merged.map((i) => i.href)).toEqual(["/", "/about", "/about/cafe", "/faq", "/rooms"]);
    expect(merged.find((i) => i.href === "/about")?.label).toBe("About us"); // the editor's wording is kept

    const hidden = { items: [...old.items!, row("/faq", "FAQ", false)] } as unknown as Navigation;
    expect(mergeChrome("en", dict, hidden, null).dict.nav.items.map((i) => i.href)).not.toContain("/faq");
    const renamed = { items: [...old.items!.slice(0, 3), row("/faq", "Questions"), old.items![3]] } as unknown as Navigation;
    expect(mergeChrome("en", dict, renamed, null).dict.nav.items.find((i) => i.href === "/faq")?.label).toBe("Questions");
  });
});

describe("CH-060 homepage room cards", () => {
  it("the carousel no longer renders the feature line", async () => {
    const src = (await import("node:fs")).readFileSync("src/components/home/RoomCarousel.tsx", "utf8");
    expect(src).not.toMatch(/room\.feature/);
    // the detail pages keep their own line
    expect((await import("node:fs")).readFileSync("src/app/(frontend)/[locale]/(hotel)/rooms/[slug]/page.tsx", "utf8")).toMatch(/room\.feature/);
    expect(rooms.every((r) => r.feature.en && r.feature.bs)).toBe(true);
  });
});

describe("CH-062 FAQ location answer", () => {
  it("has the verified address and a Google Maps link, in both languages", () => {
    for (const l of L) {
      const q = faqSections[l][0].items[0];
      expect(q.a.join(" ")).toContain("Ćumurija 8, 71000 Sarajevo");
      const links = q.a.flatMap(parseInline).filter((p) => typeof p !== "string");
      expect(links).toHaveLength(1);
      expect(links[0]).toMatchObject({ href: maps.place });
      expect(new URL(maps.place).hostname).toBe("www.google.com");
      expect(decodeURIComponent(new URL(maps.place).searchParams.get("query")!)).toBe("Hotel Central, Ćumurija 8, 71000 Sarajevo, Bosnia and Herzegovina");
    }
  });
});

describe("FAQ answer links", () => {
  it("turn approved https links into anchors and leave everything else as text", () => {
    expect(parseInline("see [Maps](https://www.google.com/maps) now")).toEqual(["see ", { text: "Maps", href: "https://www.google.com/maps" }, " now"]);
    expect(parseInline("[x](https://evil.example/phish)")).toEqual(["[x](https://evil.example/phish)"]);
    expect(parseInline("[x](javascript:alert(1))")).toEqual(["[x](javascript:alert(1))"]);
    expect(parseInline("[x](http://www.google.com/maps)")).toEqual(["[x](http://www.google.com/maps)"]);
    expect(plainText("a [b](https://www.google.com/maps) c")).toBe("a b c");
    expect(toHtml("<b>[b](https://www.google.com/maps?q=a&b=c)</b>")).toBe(
      '&lt;b&gt;<a href="https://www.google.com/maps?q=a&amp;b=c" target="_blank" rel="noopener noreferrer">b<span class="screen-reader-text"> (opens in a new tab)</span></a>&lt;/b&gt;',
    );
  });
});

describe("CH-063 FAQ parking answer", () => {
  it("is exactly the client's text (EN and BS)", () => {
    expect(faqSections.en[0].items[1].a).toEqual(["The hotel does not have private parking facilities. However, several paid public and commercial parking options are available nearby, and our reception team can provide guidance."]);
    expect(faqSections.bs[0].items[1].a).toEqual(["Hotel ne raspolaže vlastitim parkingom. Međutim, u neposrednoj blizini dostupno je nekoliko javnih i komercijalnih parkinga koji se naplaćuju, a naše osoblje na recepciji može vam pružiti dodatne informacije."]);
  });
  it("no other copy offers private or free parking", async () => {
    const fs = await import("node:fs");
    const files = ["src/content/dictionary.ts", "src/content/pages.ts", "src/content/clientCopy.ts", "src/content/layouts.ts"];
    for (const f of files) {
      const t = fs.readFileSync(f, "utf8");
      expect(t, f).not.toMatch(/free parking|besplatan parking|private parking (is|available)|vlastiti parking (je|ima)|our (own )?car park|garage|garaž/i);
    }
  });
});
