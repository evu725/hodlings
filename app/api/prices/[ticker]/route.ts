import { dailyPrices, PriceError } from "@/lib/prices";

type Context = { params: Promise<{ ticker: string }> };
const messages: Record<string, string> = {
  NOT_CONFIGURED: "Practice trading needs a free Tiingo key (TIINGO_API_KEY in .env.local).",
  UNKNOWN_TICKER: "No price history is available for this company.",
  UNAVAILABLE: "Price history is unavailable right now. Please try again.",
};

// GET /api/prices/SPOT -> { ticker, points: [{ date, close, adj }] } (about a year, oldest first)
export async function GET(_request: Request, context: Context) {
  const { ticker } = await context.params;
  try {
    const points = await dailyPrices(ticker);
    return Response.json({ ticker: ticker.toUpperCase(), points }, { headers: { "Cache-Control": "private, max-age=3600" } });
  } catch (error) {
    const code = error instanceof PriceError ? error.code : "UNAVAILABLE";
    const status = error instanceof PriceError ? error.status : 502;
    return Response.json({ error: { code, message: messages[code] } }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
