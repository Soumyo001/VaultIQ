import { describe, it, expect } from "vitest";
import { SUPPORTED_CODES } from "./currency";
import { getMinorUnitDigits, toMinor, fromMinor, formatMinor } from "./conversions";

describe("getMinorUnitDigits", () => {
    it("is 2 for ordinary currencies and 0 for JPY and KRW", () => {
        expect(getMinorUnitDigits("USD")).toBe(2);
        expect(getMinorUnitDigits("BDT")).toBe(2);
        expect(getMinorUnitDigits("JPY")).toBe(0);
        expect(getMinorUnitDigits("KRW")).toBe(0);
    });

    // Our digits are pinned in code.
    // Minor units follow ISO 4217, not ICU/CLDR. CLDR reports 0 digits for IDR and PKR
    // (cash usage), but banks, taxes and imports still use 2.
    const ZERO_DECIMAL = ["JPY", "KRW"];
    it.each(SUPPORTED_CODES)("%s has the ISO 4217 minor-unit digits", (code) => {
        expect(getMinorUnitDigits(code)).toBe(ZERO_DECIMAL.includes(code) ? 0 : 2);
    });
});

describe("toMinor / fromMinor", () => {
    it("converts major units to integer minor units", () => {
        expect(toMinor(1200.5, "BDT")).toBe(120050);
        expect(toMinor(500, "JPY")).toBe(500);
    });

    it("avoids floating-point drift", () => {
        expect(toMinor(19.99, "USD")).toBe(1999); // 19.99 * 100 = 1998.9999999999998
        expect(toMinor(0.1 + 0.2, "USD")).toBe(30);
    });

    it("converts minor units back to major units", () => {
        expect(fromMinor(120050, "BDT")).toBe(1200.5);
        expect(fromMinor(500, "JPY")).toBe(500);
    });

    it("round-trips", () => {
        expect(fromMinor(toMinor(42.42, "USD"), "USD")).toBe(42.42);
    });

    it("throws instead of producing an unsafe integer", () => {
        expect(() => toMinor(Number.MAX_SAFE_INTEGER, "USD")).toThrow();
    });
});

describe("formatMinor", () => {
    // Display must show exactly the digits we store, for every supported currency
    it.each(SUPPORTED_CODES)("%s shows exactly its stored decimal digits", (code) => {
        const decimals = formatMinor(1, code).match(/\.(\d+)/)?.[1].length ?? 0;
        expect(decimals).toBe(getMinorUnitDigits(code));
    });
    
    // Loose on purpose: exact symbols and separators depend on locale data
    it("shows decimals for 2-digit currencies and none for JPY", () => {
        expect(formatMinor(120050, "BDT")).toContain("1,200.50");
        expect(formatMinor(500, "JPY")).toContain("500");
        expect(formatMinor(500, "JPY")).not.toContain(".");
    });
});