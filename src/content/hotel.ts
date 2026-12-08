import { siteUrl } from "@/lib/site";
/**
 * Verified Hotel Central Sarajevo facts.
 * Source: https://www.hotelcentral.ba/ (EN + /bs/), retrieved 2026-10-14.
 * Do not add facts here that are not published by the hotel.
 */
export const hotel = {
  name: "Hotel Central Sarajevo",
  shortName: "Hotel Central",
  stars: 4,
  rooms: 32,
  street: "Ćumurija 8",
  postalCode: "71000",
  city: "Sarajevo",
  country: "Bosnia and Herzegovina",
  countryBs: "Bosna i Hercegovina",
  phoneDisplay: "+387 33 561 800",
  phoneHref: "tel:+38733561800",
  email: "info@hotelcentral.ba",
  website: "https://www.hotelcentral.ba/",
  facebook: "https://www.facebook.com/hotel.central.568",
  instagram: "https://www.instagram.com/hotelcentralsarajevo/",
  /** Canonical origin for metadata; see src/lib/site.ts (NEXT_PUBLIC_SITE_URL, Vercel fallbacks). */
  siteUrl,
} as const;

/**
 * Booking engine: eZee, hotel id "hotelcentralsarajevo", served at letsbook.me.
 * - bookingUrl: the official "Book now" target linked from the hotel's own menu.
 * - Search parameters: verified in the engine's own client code (the URL parser of
 *   letsbook.me/booking, checked 2026-12-08). It reads exactly: `checkin`, `checkout` (YYYY-MM-DD),
 *   `adults`, `children`, `childAges` (comma-separated), `roomtype`, `rateplan`, `raterule` and the
 *   Book-on-Google flags. There is NO parameter for the number of rooms (the legacy ipms247 redirect
 *   appends `rooms=`, which the engine ignores), so the room count is chosen inside the booking
 *   system and our widget does not offer it. See src/lib/booking.ts.
 * - Room links: `?roomtype=<roomTypeUnkid>` opens the engine filtered to that room; the ids are the
 *   public roomTypeUnkid values the engine itself loads (checked 2026-11-20).
 */
export const booking = {
  hotelId: "hotelcentralsarajevo",
  bookingUrl: "https://letsbook.me/booking/hotelcentralsarajevo",
  /** Limits enforced by the engine's URL parser (adults 0-50, children 0-30). */
  maxAdults: 10,
  maxChildren: 10,
  roomUrl: (roomTypeId: string) =>
    `https://letsbook.me/booking/hotelcentralsarajevo?roomtype=${roomTypeId}`,
} as const;

export const maps = {
  query: "Hotel Central, Ćumurija 8, 71000 Sarajevo",
  directions:
    "https://www.google.com/maps/dir/?api=1&destination=" +
    encodeURIComponent("Hotel Central, Ćumurija 8, 71000 Sarajevo, Bosnia and Herzegovina"),
  /** Google Maps page of the hotel itself (search for the verified name and address), used in the FAQ answer about where the hotel is. */
  place: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("Hotel Central, Ćumurija 8, 71000 Sarajevo, Bosnia and Herzegovina"),
  /** Google's keyless place embed (the target that maps.google.com/maps?output=embed redirects to). */
  embed:
    "https://www.google.com/maps/embed?origin=mfe&pb=!1m3!2m1!1s" +
    encodeURIComponent("Hotel Central, Ćumurija 8, Sarajevo").replace(/%20/g, "+") +
    "!6i16",
} as const;
