import { parseRates, RateTable } from "../utils/currency-util/rates";
import { FRANKFURTER_API_BASE, CACHE_TTL_MS } from "../data/constants";
import ExchangeRate from "../db/models/exchange-rate.schema";
import { ExchangeRateType } from "../types/exchange-rate.type";

function getDateKey(date: Date): string {
    if(Number.isNaN(date.getTime())) {
        throw new Error("Invalid date provided");
    }
    return date.toISOString().slice(0, 10);
}

export async function getRatesForDate(date: Date): Promise<RateTable> {
    const requestedKey = getDateKey(date);
    const todayKey = getDateKey(new Date());

    const key = requestedKey > todayKey ? todayKey : requestedKey;
    const isPastKey = key < todayKey;
    try {
        
        const cached = await ExchangeRate.findOne({date: key}).lean<ExchangeRateType>();
        if(cached) {
            if(isPastKey) {
                return cached.rates;
            }

            const age = Date.now() - cached.fetched_at.getTime();
            if(age >= 0 && age < CACHE_TTL_MS) {
                return cached.rates;
            }
        }

        const url = new URL(FRANKFURTER_API_BASE);
        url.searchParams.set("base", "usd");
        if(isPastKey) url.searchParams.set("date", key);

        const res = await fetch(url, {
            cache: "no-store",
            signal: AbortSignal.timeout(5000),
        });
        if(!res.ok) {
            throw new Error(`Frankfurter API returned HTTP ${res.status}: ${res.statusText}`);
        }

        const rates: RateTable = parseRates(await res.json());
        const fetched_at = new Date();

        const newRate = await ExchangeRate.findOneAndUpdate(
            {date: key},
            {$set: {
                rates,
                fetched_at,
            }},
            {
                upsert: true,
                new: true,
                runValidators: true,
                setDefaultsOnInsert: true,
            }
        ).lean<ExchangeRateType>();
        if(!newRate) {
            throw new Error("Failed to save exchange rate");
        }

        return newRate.rates;

    } catch (err: any) {
        console.error("[EXCHANGE RATE ENGINE /lib/engines/exchange-rate-engine.ts]", err);
        if(err.code === 11000) {
            const winner = await ExchangeRate.findOne({date: key}).lean<ExchangeRateType>();
            if(winner) return winner.rates;
        }
        const fallback = await ExchangeRate.findOne({}).sort({date: -1}).lean<ExchangeRateType>();
        if(fallback) return fallback.rates;
        throw new Error(`Exchange rates are unavailable and no cache rates exist: ${err}`);
    }
}