import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { useExchangeRates } from "./use-fetch-exr";
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";

jest.mock("./use-bank-holiday", () => ({
  useBankHolidays: () => ({
    isSuccess: true,
    data: { "2024-01-01": "holiday" },
  }),
}));
const original = global.fetch;
afterEach(() => {
  global.fetch = original;
});
function render(dates: string[]) {
  const client = new QueryClient();
  return renderHook(() => useExchangeRates(dates), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}
it("resolves 25 dates across five years with five static requests, including a weekend and New Year rollover", async () => {
  const fetcher = jest.fn(async (path: string) => ({
    ok: true,
    json: async () => JSON.parse(readFileSync(`public${path}`, "utf8")),
  }));
  global.fetch = fetcher as unknown as typeof fetch;
  const dates = [2020, 2021, 2022, 2023, 2024].flatMap((year) =>
    ["02", "05", "08", "10", "11"].map((month) => `${year}-${month}-15`),
  );
  const { result } = render([
    ...dates,
    "2024-01-01",
    "2024-11-16",
    "2024-11-15",
  ]);
  await waitFor(() => expect(result.current.isFetching).toBe(false));
  expect(result.current.isError).toBe(false);
  expect(Object.keys(result.current.values)).toHaveLength(27);
  expect(result.current.values["2024-11-16"]).toBe(1.0583);
  expect(result.current.values["2024-01-01"]).toBe(1.105);
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual(
    [2020, 2021, 2022, 2023, 2024].map((y) => `/exchange-rates/${y}.json`),
  );
});
it("does not silently substitute a rate for a missing publication", async () => {
  global.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({ "2024-11-14": 1.1 }),
  })) as unknown as typeof fetch;
  const { result } = render(["2024-11-15"]);
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.values).toEqual({});
});
