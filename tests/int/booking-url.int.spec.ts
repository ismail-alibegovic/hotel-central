import { describe, expect, it } from "vitest";
import { booking } from "@/content/hotel";
import { bookingSearchUrl, isoDate } from "@/lib/booking";

/**
 * letsbook.me reads only checkin, checkout (YYYY-MM-DD), adults, children (+ childAges, roomtype, rateplan, raterule).
 * It has no parameter for the number of rooms, so the widget must not send or offer one.
 */
describe("booking search URL", () => {
  const url = (adults: number, children: number) =>
    new URL(bookingSearchUrl({ checkin: new Date(2026, 11, 23), checkout: new Date(2026, 11, 26), adults, children }));

  it("sends dates and guests in the parameters the engine reads", () => {
    const u = url(2, 0);
    expect(`${u.origin}${u.pathname}`).toBe(booking.bookingUrl);
    expect(Object.fromEntries(u.searchParams)).toEqual({ checkin: "2026-12-23", checkout: "2026-12-26", adults: "2", children: "0" });
  });

  it("carries adults and children and never a room count", () => {
    const u = url(3, 2);
    expect(u.searchParams.get("adults")).toBe("3");
    expect(u.searchParams.get("children")).toBe("2");
    expect([...u.searchParams.keys()].sort()).toEqual(["adults", "checkin", "checkout", "children"]);
  });

  it("keeps guests inside the widget's limits", () => {
    expect(url(0, -1).searchParams.get("adults")).toBe("1");
    expect(url(0, -1).searchParams.get("children")).toBe("0");
    expect(url(99, 99).searchParams.get("adults")).toBe(String(booking.maxAdults));
  });

  it("formats local dates as YYYY-MM-DD", () => {
    expect(isoDate(new Date(2027, 0, 5))).toBe("2027-01-05");
  });
});
