import { parseRates, RateTable } from "../utils/currency-util/rates";
import { QUOTES } from "../utils/currency-util/currency";
import { FRANKFURTER_API_BASE, CACHE_TTL_MS, MAX_FALLBACK_AGE_DAYS } from "../data/constants";
import ExchangeRate from "../db/models/exchange-rate.schema";
import { ExchangeRateType } from "../types/exchange-rate.type";

function getDateKey(date: Date): string {
    if(Number.isNaN(date.getTime())) {
        throw new Error("Invalid date provided");
    }
    return date.toISOString().slice(0, 10);
}

function shiftDateKey(key: string, days: number): string {
    const d = new Date(`${key}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

function isFresh(fetched_at: Date): boolean {
    const age = Date.now() - fetched_at.getTime();
    return age >= 0 && age < CACHE_TTL_MS;
}

const isDuplicateKeyError = (error: unknown): boolean => 
    typeof error === "object" && error !== null && "code" in error && error.code === 11000;

async function fetchRates(key: string, isPast: boolean): Promise<RateTable> {
    console.log("FETCHING", key);
    const url = new URL(FRANKFURTER_API_BASE);
    url.searchParams.set("base", "usd");
    url.searchParams.set("quotes", QUOTES);
    if(isPast) url.searchParams.set("date", key);

    const res = await fetch(url, {
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
    });
    if(!res.ok) throw new Error(`Frankfurter API returned HTTP ${res.status}`);
    console.log("FETCH COMPLETE FOR ", key);
    return parseRates(await res.json());
}

async function saveRates(key: string, rates: RateTable): Promise<void> {
    try {
        await ExchangeRate.findOneAndUpdate(
            { date: key },
            { $set: { rates, fetched_at: new Date() } },
            { upsert: true, runValidators: true },
        );
    } catch (err: unknown) {
        if(isDuplicateKeyError(err)) return;
        console.error(`[exchange-rate-engine] could not cache rates for ${key}: ${err}`);
    }
}

async function fetchFallbackRates(key: string): Promise<RateTable|null> {
    const fallback = await ExchangeRate.findOne(
        {date: {
            $gte: shiftDateKey(key, -MAX_FALLBACK_AGE_DAYS),
            $lte: key
        }}
    ).sort({date: -1}).lean<ExchangeRateType>();
    return fallback?.rates ?? null;
}

export async function getRatesForDate(date: Date): Promise<RateTable> {
    const requestedKey = getDateKey(date);
    const todayKey = getDateKey(new Date());

    const key = requestedKey > todayKey ? todayKey : requestedKey; // clamped to either today or past date
    const isPastKey = key < todayKey;
    
    const cached: ExchangeRateType|null = await ExchangeRate.findOne({date: key}).lean<ExchangeRateType>();
    if(cached && (isPastKey || isFresh(cached.fetched_at))) return cached.rates;
    
    try {
        const rates: RateTable = await fetchRates(key, isPastKey);
        await saveRates(key, rates);
        return rates;
    } catch (err: unknown) {
        console.error(`[exchange-rate-engine] fetch for ${key} failed: ${err}`);
        const fallback = cached?.rates ?? (await fetchFallbackRates(key));
        if(fallback) {
            console.warn(`[exchange-rate-engine] serving stored rates for ${key}`);
            return fallback;
        }
        throw new Error(`Exchange rates for ${key} are unavailable`, {cause: err});
    }
}