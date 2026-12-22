import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fetchEcbRates, parseEcbRates, type Rates } from "../lib/ecb";

async function update() {
  const first = 1999,
    last = new Date().getUTCFullYear() - 1;
  const start = `${first}-01-01`,
    end = `${last}-12-31`;
  const input = process.argv[2];
  const rates = input
    ? parseEcbRates(JSON.parse(readFileSync(input, "utf8")), start, end)
    : await fetchEcbRates(start, end, AbortSignal.timeout(180000));
  const years: Record<string, Rates> = {};
  for (const date of Object.keys(rates).sort()) {
    (years[date.slice(0, 4)] ??= {})[date] = rates[date];
  }
  for (let year = first; year <= last; year++) {
    const days = Object.keys(years[year] ?? {});
    if (
      days.length < 250 ||
      days[0] > `${year}-01-07` ||
      days[days.length - 1] < `${year}-12-24` ||
      days.some(
        (date, i) =>
          i > 0 && Date.parse(date) - Date.parse(days[i - 1]) > 7 * 86400000,
      )
    )
      throw new Error(`Incomplete ECB year ${year}`);
  }
  const dir = "public/exchange-rates";
  mkdirSync(dir, { recursive: true });
  const save = (path: string, data: unknown) =>
    writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
  for (const [year, data] of Object.entries(years))
    save(`${dir}/${year}.json`, data);
  save("lib/ecb-coverage.json", { first, last });
  console.log(
    `${Object.keys(rates).length} ECB observations (${first}-${last})`,
  );
}
void update();
