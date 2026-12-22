import assert from "node:assert/strict";

const endpoint =
  "https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A";
const target = "2024-11-15";
const format = process.argv[2] ?? "json";
assert.ok(["csv", "json"].includes(format), "Expected csv or json");

function parse(text) {
  if (format === "json") {
    const { structure, dataSets } = JSON.parse(text);
    const dates = structure.dimensions.observation[0].values;
    const observations = dataSets[0].series["0:0:0:0:0"].observations;
    return new Map(
      Object.entries(observations).map(([i, [rate]]) => [dates[i].id, rate]),
    );
  }
  // Only read the fixed, unquoted prefix; later descriptive fields may contain commas.
  const [header, ...rows] = text.trim().split(/\r?\n/);
  assert.deepEqual(header.split(",").slice(6, 8), ["TIME_PERIOD", "OBS_VALUE"]);
  return new Map(
    rows.map((row) => {
      const fields = row.split(",", 8);
      assert.equal(fields[0], "EXR.D.USD.EUR.SP00.A");
      return [fields[6], Number(fields[7])];
    }),
  );
}

const rates = [];
for (const [startPeriod, endPeriod] of [
  [target, target],
  ["2024-01-01", "2024-12-31"],
]) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams(
    format === "json"
      ? { format: "jsondata", detail: "dataonly", startPeriod, endPeriod }
      : { startPeriod, endPeriod, format: "csvdata" },
  );
  const result = { format, startPeriod, endPeriod };
  const start = performance.now();
  const elapsed = () => Math.round(performance.now() - start);
  try {
    const response = await fetch(url, {
      headers: format === "csv" ? { Accept: "text/csv" } : {},
      signal: AbortSignal.timeout(30000),
      redirect: "error",
    });
    result.headersMs = elapsed();
    result.status = response.status;
    const text = await response.text();
    result.bytes = Buffer.byteLength(text);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const observations = parse(text);
    result.observations = observations.size;
    assert.ok(
      startPeriod === endPeriod
        ? observations.size === 1
        : observations.size > 240,
      "Incomplete response",
    );
    const rate = observations.get(target);
    assert.ok(Number.isFinite(rate) && rate > 0, `Invalid rate for ${target}`);
    result.rate = rate;
    rates.push(rate);
  } catch (error) {
    result.error = error.cause?.message ?? error.message;
    process.exitCode = 1;
  } finally {
    result.totalMs = elapsed();
    console.log(JSON.stringify(result));
  }
  if (result.status === 429 || result.status === 403) break;
}
if (rates.length === 2)
  assert.equal(rates[0], rates[1], "Day and year disagree");
