import { booking } from "@/content/hotel";

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar date as YYYY-MM-DD, the only date format letsbook.me accepts. */
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export type BookingSearch = {
  checkin: Date;
  checkout: Date;
  adults: number;
  children: number;
};

/**
 * Search URL for the hotel's booking engine. Only parameters the engine actually reads are sent
 * (checkin, checkout, adults, children); the number of rooms is not supported by the engine
 * and is chosen there. Values are clamped to the engine's limits.
 */
export function bookingSearchUrl(
  { checkin, checkout, adults, children }: BookingSearch,
  destination: string = booking.bookingUrl,
): string {
  const clamp = (n: number, min: number, max: number) => Math.min(Math.max(Math.floor(n) || 0, min), max);
  const q = new URLSearchParams({
    checkin: isoDate(checkin),
    checkout: isoDate(checkout),
    adults: String(clamp(adults, 1, booking.maxAdults)),
    children: String(clamp(children, 0, booking.maxChildren)),
  });
  const target = new URL(destination);
  for (const [key, value] of q) target.searchParams.set(key, value);
  return target.href;
}
