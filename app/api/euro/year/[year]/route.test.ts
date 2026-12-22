/** @jest-environment node */
import { GET } from "./route";
const get = (year: string) =>
  GET(new Request("http://localhost"), { params: { year } });
beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date("2026-03-01T10:00:00Z"));
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});
it("requests year-to-date once for concurrent callers and omits null observations", async () => {
  const fetcher = jest.spyOn(global, "fetch").mockResolvedValue(
    Response.json({
      structure: {
        dimensions: {
          observation: [
            { values: [{ id: "2026-01-01" }, { id: "2026-01-02" }] },
          ],
        },
      },
      dataSets: [
        {
          series: { "0:0:0:0:0": { observations: { 0: [null], 1: [1.15] } } },
        },
      ],
    }),
  );
  const responses = await Promise.all([get("2026"), get("2026")]);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][0]).toContain(
    "startPeriod=2026-01-01&endPeriod=2026-03-01",
  );
  for (const response of responses) {
    expect(await response.json()).toEqual({ "2026-01-02": 1.15 });
    expect(response.headers.get("Vercel-CDN-Cache-Control")).toContain(
      "s-maxage=300",
    );
  }
});
it("rejects future years and never caches failed ECB calls", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  const fetcher = jest
    .spyOn(global, "fetch")
    .mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"))
    .mockResolvedValueOnce(Response.json({}));
  expect((await get("2027")).status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
  for (const status of [504, 502]) {
    const r = await get("2026");
    expect(r.status).toBe(status);
    expect(r.headers.get("Cache-Control")).toBe("no-store");
  }
});
