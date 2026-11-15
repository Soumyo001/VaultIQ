import { CurrencyCode } from "../utils/currency-util/currency";

export type ExchangeRateType = {
    _id: string;
    date: string;
    rates: Record<CurrencyCode, number>;
    fetched_at: Date;
}