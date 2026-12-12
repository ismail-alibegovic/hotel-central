/**
 * The interactive parts of the site (menu, booking bar, room carousel, event form, price list, language switch) are the
 * same React components as on the Next.js site. Each sits in the page as
 *   <div class="hc-island" data-island="Name"><script type="application/json">props</script>…server HTML…</div>
 * (an Elementor HTML widget, or the theme's header), and is started here.
 */
import { createRoot } from "react-dom/client";
import type { ComponentType } from "react";
import { Header } from "@/components/Header";
import { DaySpaHeader } from "@/components/dayspa/DaySpaHeader";
import { ClubHeader } from "@/components/club/ClubHeader";
import { BookingBar } from "@/components/booking/BookingBar";
import { RoomCarousel } from "@/components/home/RoomCarousel";
import { EventEnquiry } from "@/components/EventEnquiry";
import { PriceList } from "@/components/dayspa/PriceList";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { altStore } from "@/lib/altLocales";
import { hc, wpHref } from "./shims/hc";

const islands: Record<string, ComponentType<never>> = {
  Header,
  DaySpaHeader,
  ClubHeader,
  BookingBar,
  RoomCarousel,
  EventEnquiry,
  PriceList,
  LanguageSwitcher,
} as unknown as Record<string, ComponentType<never>>;

// The event form posts to the Next.js API; here the same request goes to WordPress (Hotel Central setup → REST).
const nativeFetch = window.fetch.bind(window);
window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
  if (typeof input === "string" && input === "/api/contact" && hc().restUrl) return nativeFetch(hc().restUrl + "hc/v1/contact", init);
  return nativeFetch(input, init);
};

// Some components write plain <a href="/en/…"> links (the spa and club headers); point them at this site's pages.
function fixLinks(root: HTMLElement) {
  root.querySelectorAll<HTMLAnchorElement>('a[href^="/en"], a[href^="/bs"]').forEach((a) => {
    const from = a.getAttribute("href") ?? "";
    if (!/^\/(en|bs)(\/|#|$)/.test(from)) return;
    const to = wpHref(from);
    if (to !== from) a.setAttribute("href", to);
  });
}

function mount(el: HTMLElement) {
  if (el.dataset.mounted) return;
  const C = islands[el.dataset.island ?? ""];
  const json = el.querySelector(":scope > script[type='application/json']");
  if (!C || !json) return;
  let props: Record<string, unknown>;
  try {
    props = JSON.parse(json.textContent ?? "{}");
  } catch {
    return;
  }
  el.dataset.mounted = "1";
  const P = C as unknown as ComponentType<Record<string, unknown>>;
  // React draws the same markup as the server HTML it replaces.
  createRoot(el).render(<P {...props} />);
  new MutationObserver(() => fixLinks(el)).observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ["href"] });
}

function start() {
  // The language switch goes to this page's translation (Polylang), also for pages added in WordPress.
  if (hc().alt) altStore.set(hc().alt as never);
  if (document.body.classList.contains("elementor-editor-active")) return; // the editor shows the server HTML
  document.querySelectorAll<HTMLElement>(".hc-island").forEach(mount);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
