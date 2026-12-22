const endpoint =
  "https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A";
const pending = new Map<string, Promise<number>>();

async function load(date: string): Promise<number> {
  const query = new URLSearchParams({
    format: "jsondata",
    detail: "dataonly",
    startPeriod: date,
    endPeriod: date,
  });
  const start = Date.now();
  const signal = AbortSignal.timeout(8000);
  let status;
  try {
    const response = await fetch(`${endpoint}?${query}`, {
      cache: "no-store",
      signal,
    });
    status = response.status;
    if (!response.ok) throw new Error("ECB unavailable");
    const body = await response.json();
    const rate =
      body.dataSets?.[0]?.series?.["0:0:0:0:0"]?.observations?.[0]?.[0];
    if (
      !Number.isFinite(rate) ||
      rate <= 0 ||
      body.structure?.dimensions?.observation?.[0]?.values?.[0]?.id !== date
    )
      throw new Error("Invalid ECB observation");
    return rate;
  } finally {
    console.info("ECB lookup", {
      status,
      elapsedMs: Date.now() - start,
      timeout: signal.aborted,
    });
  }
}

export async function GET(
  _request: Request,
  { params: { date } }: { params: { date: string } },
) {
  const invalid = { headers: { "Cache-Control": "no-store" } };
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date ||
    date < "1999-01-01" ||
    date > new Date().toISOString().slice(0, 10)
  )
    return Response.json(
      { error: "Invalid date" },
      { ...invalid, status: 400 },
    );
  try {
    const result =
      pending.get(date) ?? load(date).finally(() => pending.delete(date));
    pending.set(date, result);
    const rate = await result;
    const historical = Date.now() - Date.parse(date) > 7 * 86400000;
    return Response.json(rate, {
      headers: {
        "Cache-Control": `public, max-age=${historical ? 86400 : 300}`,
        "Vercel-CDN-Cache-Control": `public, s-maxage=${historical ? 31536000 : 300}`,
      },
    });
  } catch (error) {
    const timeout =
      error instanceof DOMException && error.name === "TimeoutError";
    return Response.json(
      { error: "Exchange rate unavailable" },
      { ...invalid, status: timeout ? 504 : 502 },
    );
  }
}
