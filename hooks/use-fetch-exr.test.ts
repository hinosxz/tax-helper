/** @jest-environment node */
import { fetchYear, retryRate } from "./use-fetch-exr";
const signal = new AbortController().signal;
afterEach(() => {
  jest.restoreAllMocks();
});
it("falls back to the annual API when a bundled file is missing", async () => {
  const fetcher = jest
    .spyOn(global, "fetch")
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(Response.json({ "2024-01-02": 1.05 }));
  await fetchYear("2024", signal);
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
    "/exchange-rates/2024.json",
    "/api/euro/year/2024",
  ]);
});
it("limits simultaneous requests", async () => {
  let active = 0,
    peak = 0;
  jest.spyOn(global, "fetch").mockImplementation(async () => {
    peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
    return Response.json({ "2024-01-02": 1.05 });
  });
  await Promise.all(
    Array.from({ length: 25 }, () => fetchYear("2024", signal)),
  );
  expect(peak).toBe(4);
});
it.each([
  [400, false],
  [429, true],
  [504, true],
] as const)("checks HTTP %i before parsing", async (status, retry) => {
  jest
    .spyOn(global, "fetch")
    .mockResolvedValue(new Response("not JSON", { status }));
  const error = await fetchYear("2024", signal).catch((e) => e);
  expect(error).toBeInstanceOf(Error);
  expect(retryRate(0, error)).toBe(retry);
  expect(retryRate(2, error)).toBe(false);
});
it.each([0, -1, { error: "busy" }])(
  "rejects invalid rate %j",
  async (value) => {
    jest
      .spyOn(global, "fetch")
      .mockResolvedValue(Response.json({ "2024-01-02": value }));
    await expect(fetchYear("2024", signal)).rejects.toThrow(
      "Invalid exchange rate",
    );
  },
);
