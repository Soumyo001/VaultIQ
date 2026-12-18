import { CurrencyCode, ZERO_DECIMAL_CODES } from "./currency";

// minor units follow ISO 4217, not ICU/CLDR
export function getMinorUnitDigits(code: CurrencyCode): number {
    // this may give inconsistent values if node upgrade changes the decimal digits
    // return new Intl.NumberFormat("en", {style: "currency", currency: code})
    //             .resolvedOptions().maximumFractionDigits ?? 2;

    return ZERO_DECIMAL_CODES.has(code) ? 0 : 2;
}

export function toMinor(amount: number, code: CurrencyCode): number {
    const fractionDigits = getMinorUnitDigits(code);
    const factor = Math.pow(10, fractionDigits);
    const minor = Math.round(amount * factor);
    if(!Number.isSafeInteger(minor)) throw new Error(`Invalid amount: ${amount}`);
    return minor;
}

export function fromMinor(minorAmount: number, code: CurrencyCode): number {
    const fractionDigits = getMinorUnitDigits(code);
    const factor = Math.pow(10, fractionDigits);
    const majorAmount = minorAmount / factor;
    const result = majorAmount.toFixed(fractionDigits);
    return Number.parseFloat(result);
}

export function formatMinor(minorAmount: number, code: CurrencyCode, locale: string = "en"): string {
    const fractionDigits = getMinorUnitDigits(code);
    const factor = Math.pow(10, fractionDigits);
    const majorAmount = minorAmount / factor;
    return new Intl.NumberFormat(locale, {
            style: "currency", 
            currency: code, 
            currencyDisplay: "narrowSymbol",
            minimumFractionDigits: fractionDigits,
            maximumFractionDigits: fractionDigits,
        }).format(majorAmount);
}