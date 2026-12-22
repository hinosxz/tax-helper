import { ONE_DAY } from "@/lib/constants";
import { useQueries } from "@tanstack/react-query";
import pLimit from "p-limit";
import { useBankHolidays } from "./use-bank-holiday";
import { dayBefore, isWeekend } from "@/lib/date";
import coverage from "@/lib/ecb-coverage.json";
import type { Rates } from "@/lib/ecb";

const limit = pLimit(4);
class HttpError extends Error {
  constructor(readonly status: number) {
    super(`Exchange rate HTTP ${status}`);
  }
}
export const retryRate = (attempt: number, error: unknown) =>
  attempt < 2 &&
  (error instanceof HttpError
    ? [408, 429].includes(error.status) || error.status >= 500
    : error instanceof TypeError);
const bundled = (year: string) =>
  Number(year) >= coverage.first && Number(year) <= coverage.last;
export const fetchYear = (year: string, signal: AbortSignal) =>
  limit(async () => {
    if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
    const api = `/api/euro/year/${year}`;
    let response = await fetch(
      bundled(year) ? `/exchange-rates/${year}.json` : api,
      { signal },
    );
    if (bundled(year) && response.status === 404)
      response = await fetch(api, { signal });
    if (!response.ok) throw new HttpError(response.status);
    const rates: Rates = await response.json();
    if (
      !rates ||
      typeof rates !== "object" ||
      !Object.keys(rates).length ||
      Object.entries(rates).some(
        ([date, rate]) =>
          !date.startsWith(`${year}-`) || !Number.isFinite(rate) || rate <= 0,
      )
    )
      throw new Error("Invalid exchange rate");
    return rates;
  });

export const useExchangeRates = (dates: string[]) => {
  const holidays = useBankHolidays();
  const adjusted = dates.map((date) => {
    while (holidays.data?.[date] || isWeekend(date)) date = dayBefore(date);
    return date;
  });
  const years = Array.from(new Set(adjusted.map((date) => date.slice(0, 4))));
  const results = useQueries({
    queries: years.map((year) => ({
      queryKey: ["USD_EUR_YEAR", year],
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchYear(year, signal),
      enabled: holidays.isSuccess && !holidays.isFetching,
      staleTime: bundled(year) ? ONE_DAY : 300000,
      retry: retryRate,
      retryDelay: (attempt: number) =>
        1000 * 2 ** attempt + Math.random() * 500,
    })),
  });
  const byYear = new Map(years.map((year, i) => [year, results[i]]));
  const values: Record<string, number> = {};
  let missing = false;
  adjusted.forEach((date, i) => {
    const result = byYear.get(date.slice(0, 4));
    if (!result?.isSuccess) return;
    const rate = result.data[date];
    // Never substitute a different publication date for a missing rate.
    if (rate === undefined) missing = true;
    else values[dates[i]] = rate;
  });
  return {
    values,
    isFetching:
      holidays.isFetching ||
      (results.some((r) => r.isPending || r.isFetching) && !holidays.isError),
    isError: holidays.isError || missing || results.some((r) => r.isError),
  };
};
