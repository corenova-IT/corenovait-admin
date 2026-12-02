import { describe, expect, it } from "vitest";
import { convertMinor, formatShown, parseDisplayCookie, parsePerBase, serializeDisplay } from "@/lib/display-currency";

describe("display currency", () => {
  it("converts base minor units with the typed rate", () => {
    // A$100.00 at 1 AUD = 277.5 PKR is PKR 27,750.00
    expect(convertMinor(10000, "AUD", { currency: "PKR", perBase: 277.5 })).toEqual({ minor: 2775000, currency: "PKR" });
    expect(convertMinor(10000, "AUD", { currency: "GBP", perBase: 0.5 })).toEqual({ minor: 5000, currency: "GBP" });
  });
  it("leaves the amount alone with no choice or the base currency", () => {
    expect(convertMinor(12345, "AUD", null)).toEqual({ minor: 12345, currency: "AUD" });
    expect(convertMinor(12345, "AUD", { currency: "AUD", perBase: 3 })).toEqual({ minor: 12345, currency: "AUD" });
  });
  it("formats in the chosen currency", () => {
    expect(formatShown(10000, "AUD", { currency: "USD", perBase: 0.65 })).toContain("65");
  });
  it("round-trips the cookie and rejects bad ones", () => {
    const d = { currency: "PKR", perBase: 277.5 };
    expect(parseDisplayCookie(serializeDisplay(d))).toEqual(d);
    for (const bad of ["", "pkr:277", "PKR:0", "PKR:-3", "PKR:abc", "PKRX:2", "PKR:1e9", undefined, null]) expect(parseDisplayCookie(bad as string)).toBeNull();
  });
  it("parses a typed rate", () => {
    expect(parsePerBase("277.5")).toBe(277.5);
    expect(parsePerBase(" 1,200 ")).toBe(1200);
    for (const bad of ["", "0", "-1", "abc", "1.123456789", "12345678901"]) expect(parsePerBase(bad)).toBeNull();
  });
});
