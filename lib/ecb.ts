export type Rates = Record<string, number>;
interface EcbResponse {
  dataSets: Array<{
    series: { "0:0:0:0:0": { observations: Record<string, [number | null]> } };
  }>;
  structure: {
    dimensions: { observation: Array<{ values: Array<{ id: string }> }> };
  };
}

export function parseEcbRates(
  data: EcbResponse,
  start: string,
  end: string,
): Rates {
  const dates = data.structure.dimensions.observation[0].values;
  const observations = data.dataSets[0].series["0:0:0:0:0"].observations;
  const rates: Rates = {};
  for (const [index, [rate]] of Object.entries(observations)) {
    const date = dates[Number(index)].id;
    // ECB includes explicit nulls on some non-publication days.
    if (rate === null) continue;
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      date < start ||
      date > end ||
      date in rates ||
      !Number.isFinite(rate) ||
      rate <= 0
    )
      throw new Error("Invalid ECB observation");
    rates[date] = rate;
  }
  if (
    !Object.keys(rates).length ||
    Object.keys(observations).length !== dates.length
  )
    throw new Error("Missing ECB observations");
  return rates;
}

export async function fetchEcbRates(
  start: string,
  end: string,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({
    format: "jsondata",
    detail: "dataonly",
    startPeriod: start,
    endPeriod: end,
  });
  const response = await fetch(
    `https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?${query}`,
    { signal, cache: "no-store" },
  );
  if (!response.ok) throw new Error(`ECB HTTP ${response.status}`);
  return parseEcbRates(await response.json(), start, end);
}
