import { CurrencyCode } from "@/lib/utils/currency-util/currency";
import { Schema, models, model, Document } from "mongoose";

export interface IExchangeRate extends Document {
    date: string;
    rates: Record<CurrencyCode, number>;
    fetched_at: Date;
    createdAt: Date;
    updatedAt: Date;
}


const ExchangeRateSchema = new Schema<IExchangeRate>({
    date: {type: String, required: true, unique: true, match: /^\d{4}-\d{2}-\d{2}$/},
    rates: {type: Schema.Types.Mixed, required: true},
    fetched_at: {type: Date, required: true},
}, 
{
    timestamps: true,
    collection: "exchange_rates"
});

const ExchangeRate = models.ExchangeRate || model<IExchangeRate>("ExchangeRate", ExchangeRateSchema);
export default ExchangeRate;