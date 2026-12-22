import { fetchEcbRates, type Rates } from "@/lib/ecb";

const pending = new Map<string, Promise<Rates>>();
const noStore = { "Cache-Control": "no-store" };
async function load(year: string, today: string) {
  const start = Date.now();
  const signal = AbortSignal.timeout(8000);
  const end = year === today.slice(0, 4) ? today : `${year}-12-31`;
  try {
    const rates = await fetchEcbRates(`${year}-01-01`, end, signal);
    if (end !== today && Object.keys(rates).length < 250)
      throw new Error("Incomplete year");
    return rates;
  } finally {
    console.info("ECB year", {
      year,
      elapsedMs: Date.now() - start,
      timeout: signal.aborted,
    });
  }
}
export async function GET(
  _request: Request,
  { params: { year } }: { params: { year: string } },
) {
  const today = new Date().toISOString().slice(0, 10);
  if (!/^\d{4}$/.test(year) || year < "1999" || year > today.slice(0, 4))
    return Response.json(
      { error: "Invalid year" },
      { status: 400, headers: noStore },
    );
  try {
    const request =
      pending.get(year) ??
      load(year, today).finally(() => pending.delete(year));
    pending.set(year, request);
    const rates = await request;
    const ttl = year === today.slice(0, 4) ? 300 : 86400;
    return Response.json(rates, {
      headers: {
        "Cache-Control": `public, max-age=${ttl}`,
        "Vercel-CDN-Cache-Control": `public, s-maxage=${ttl}`,
      },
    });
  } catch (error) {
    console.error("ECB year unavailable", error);
    return Response.json(
      { error: "Exchange rates unavailable" },
      {
        status:
          error instanceof DOMException && error.name === "TimeoutError"
            ? 504
            : 502,
        headers: noStore,
      },
    );
  }
}
