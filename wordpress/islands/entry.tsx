/**
 * The interactive parts of the site (menu, booking bar, room carousel, event form, price list, language switch) are the
 * same React components as on the Next.js site. Each sits in the page as
 *   <div class="hc-island" data-island="Name"><script type="application/json">props</script>…server HTML…</div>
 * (an Elementor HTML widget, or the theme's header), and is started here.
 */
import { createRoot, type Root } from "react-dom/client";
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
import { booking } from "@/content/hotel";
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

const active = new Map<HTMLElement, { root: Root; links: MutationObserver }>();

function mount(el: HTMLElement, preview: boolean) {
  if (el.dataset.mounted) return;
  const C = islands[el.dataset.island ?? ""];
  const json = el.querySelector(":scope > script[type='application/json']");
  if (!C || !json) return;
  if (preview && !el.closest('[data-widget_type^="hc_"]')) return;
  let props: Record<string, unknown>;
  try {
    props = JSON.parse(json.textContent ?? "{}");
  } catch {
    return;
  }
  el.dataset.mounted = "1";
  const P = C as unknown as ComponentType<Record<string, unknown>>;
  // React draws the same markup as the server HTML it replaces.
  const root = createRoot(el);
  root.render(<P {...props} preview={preview} />);
  const links = new MutationObserver(() => fixLinks(el));
  links.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ["href"] });
  active.set(el, { root, links });
}

// In the editor, sections are drawn by Elementor in the browser: mark the new ones as the server does (style-controls.php).
function markNewSections() {
  document.querySelectorAll<HTMLElement>(".e-con").forEach((el) => {
    const isNew =
      [...el.classList].every((c) => /^(e-|elementor-|ui-|animated|hc-new$)/.test(c)) &&
      !el.querySelector(":scope > .hc-c, :scope > .hc-img, :scope > .e-con-inner > .hc-c, :scope > .e-con-inner > .hc-img");
    if (el.classList.contains("hc-new") !== isNew) el.classList.toggle("hc-new", isNew);
  });
}

// The booking address set in WordPress is also the one the interactive parts link to.
function applyBookingAddress(url: string) {
  const sameSite = new URL(url).host === new URL(booking.bookingUrl).host;
  Object.assign(booking, {
    bookingUrl: url,
    roomUrl: (roomTypeId: string) => (sameSite ? `${url}${url.includes("?") ? "&" : "?"}roomtype=${roomTypeId}` : url),
  });
}

function start() {
  const address = hc().booking;
  if (address && address !== booking.bookingUrl && URL.canParse(address)) applyBookingAddress(address);
  // The language switch goes to this page's translation (Polylang), also for pages added in WordPress.
  if (hc().alt) altStore.set(hc().alt as never);
  const preview = hc().preview === true;
  document.querySelectorAll<HTMLElement>(".hc-island").forEach((el) => mount(el, preview));
  if (!preview) return;
  markNewSections();
  new MutationObserver(markNewSections).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });

  // Elementor replaces the widget node when rendering updated control values.
  new MutationObserver(() => {
    for (const [el, instance] of active) {
      if (el.isConnected) continue;
      instance.links.disconnect();
      instance.root.unmount();
      active.delete(el);
    }
    // A widget gets its type attribute only after its content, so look again at everything not started yet.
    document.querySelectorAll<HTMLElement>(".hc-island").forEach((el) => mount(el, true));
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-widget_type"] });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
