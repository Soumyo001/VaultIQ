import { describe, it, expect } from "vitest";
import { SUPPORTED_CODES } from "./currency";
import { parseRates, convertMinor, type RateTable } from "./rates";

const row = (quote: string, rate: unknown, base = "USD") => ({
    date: "2026-09-16",
    base,
    quote,
    rate,
});

// One row per supported non-USD currency; overrides replace a rate
function payload(overrides: Record<string, unknown> = {}) {
    return SUPPORTED_CODES.filter((c) => c !== "USD").map((code) =>
        row(code, overrides[code] ?? 2)
    );
}

describe("parseRates", () => {
    it("builds a complete table with USD pinned to 1", () => {
        const table = parseRates(payload({ BDT: 123.09, EUR: 0.87 }));
        expect(table.USD).toBe(1);
        expect(table.BDT).toBe(123.09);
        expect(table.EUR).toBe(0.87);
        expect(Object.keys(table).sort()).toEqual([...SUPPORTED_CODES].sort());
    });

    it.each([null, undefined, {}, "rates", 42])("rejects a non-array payload (%s)", (bad) => {
        expect(() => parseRates(bad)).toThrow("Unexpected rates response shape");
    });

    it("throws when a supported currency is missing", () => {
        const rows = payload().filter((r) => r.quote !== "BDT");
        expect(() => parseRates(rows)).toThrow(/Rates missing for: BDT/);
    });

    it.each([0, -1, NaN, Infinity, "1.5"])("rejects an invalid rate (%s)", (bad) => {
        expect(() => parseRates(payload({ EUR: bad }))).toThrow("Invalid rate for EUR");
    });

    it("ignores rows with another base or an unsupported quote", () => {
        const rows = [...payload(), row("XXX", 5), row("EUR", 999, "GBP")];
        const table = parseRates(rows);
        expect(table.EUR).toBe(2);
        expect("XXX" in table).toBe(false);
    });
});

describe("convertMinor", () => {
    const rates = Object.fromEntries(SUPPORTED_CODES.map((c) => [c, 1])) as RateTable;
    Object.assign(rates, { USD: 1, BDT: 120, EUR: 0.5, JPY: 150 });

    it("returns the amount unchanged for the same currency, without needing rates", () => {
        expect(convertMinor(12345, "BDT", "BDT", {} as RateTable)).toBe(12345);
    });

    it("converts between two 2-decimal currencies", () => {
        expect(convertMinor(1000, "USD", "BDT", rates)).toBe(120000); // $10.00 -> BDT 1,200.00
        expect(convertMinor(120000, "BDT", "USD", rates)).toBe(1000);
    });

    it("adjusts for different minor-unit digits (USD <-> JPY)", () => {
        expect(convertMinor(1000, "USD", "JPY", rates)).toBe(1500); // $10.00 -> JPY 1,500
        expect(convertMinor(1500, "JPY", "USD", rates)).toBe(1000);
    });

    it("converts across two non-USD currencies through the USD pivot", () => {
        // 1 EUR = 120 / 0.5 = 240 BDT
        expect(convertMinor(1000, "EUR", "BDT", rates)).toBe(240000);
    });

    it("rounds to the nearest minor unit", () => {
        const r = { ...rates, BDT: 123.09 } as RateTable;
        expect(convertMinor(1, "USD", "BDT", r)).toBe(123);
        // documents current behavior: a tiny amount can convert to 0
        expect(convertMinor(1, "BDT", "USD", rates)).toBe(0);
    });

    it("converts zero to zero", () => {
        expect(convertMinor(0, "USD", "BDT", rates)).toBe(0);
    });

    it("throws when a rate is missing", () => {
        expect(() => convertMinor(100, "USD", "BDT", { USD: 1 } as RateTable)).toThrow();
    });

    it.each([0, -5, NaN])("throws on an invalid rate (%s)", (bad) => {
        const r = { ...rates, BDT: bad } as RateTable;
        expect(() => convertMinor(100, "USD", "BDT", r)).toThrow(/Missing or invalid rate/);
    });

    it("throws instead of returning an unsafe integer", () => {
        expect(() =>
            convertMinor(Number.MAX_SAFE_INTEGER, "USD", "BDT", rates)
        ).toThrow(/overflow/i);
    });
});