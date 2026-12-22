import { ONE_DAY } from "@/lib/constants";
import { useQueries, type UseQueryResult } from "@tanstack/react-query";
import pLimit from "p-limit";
import { useBankHolidays } from "./use-bank-holiday";
import { dayBefore, isWeekend } from "@/lib/date";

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
export const fetchRate = (date: string, signal: AbortSignal) =>
  limit(async () => {
    signal.throwIfAborted();
    const response = await fetch(`/api/euro/${date}`, { signal });
    if (!response.ok) throw new HttpError(response.status);
    const rate: unknown = await response.json();
    if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0)
      throw new Error("Invalid exchange rate");
    return rate;
  });

export const useExchangeRates = (dates: string[]) => {
  const holidays = useBankHolidays();
  const adjusted = dates.map((date) => {
    while (holidays.data?.[date] || isWeekend(date)) date = dayBefore(date);
    return date;
  });
  const unique = Array.from(new Set(adjusted));
  const results = useQueries({
    queries: unique.map((date) => ({
      queryKey: ["USD_EUR_EXCHANGE_RATE", date],
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchRate(date, signal),
      enabled: holidays.isSuccess && !holidays.isFetching,
      staleTime: ONE_DAY,
      retry: retryRate,
      retryDelay: (attempt: number) =>
        1000 * 2 ** attempt + Math.random() * 500,
    })),
  });
  const byDate = new Map(unique.map((date, i) => [date, results[i]]));
  const responses: Record<string, UseQueryResult<number, unknown>> = {};
  const values: Record<string, number> = {};
  dates.forEach((date, i) => {
    const result = byDate.get(adjusted[i])!;
    responses[date] = result;
    if (result.data !== undefined) values[date] = result.data;
  });
  return {
    responses,
    values,
    isFetching: holidays.isFetching || results.some((r) => r.isFetching),
    isError: holidays.isError || results.some((r) => r.isError),
  };
};
