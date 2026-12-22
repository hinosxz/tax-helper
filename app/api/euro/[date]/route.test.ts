/** @jest-environment node */
import { GET } from "./route";
const date = "2024-11-15";
const get = (value = date) =>
  GET(new Request("http://localhost"), { params: { date: value } });
const valid = () =>
  Response.json({
    structure: { dimensions: { observation: [{ values: [{ id: date }] }] } },
    dataSets: [{ series: { "0:0:0:0:0": { observations: { 0: [1.0583] } } } }],
  });
afterEach(() => {
  jest.restoreAllMocks();
});
it("shares concurrent calls and caches validated historical data at the CDN", async () => {
  const fetcher = jest.spyOn(global, "fetch").mockResolvedValue(valid());
  const results = await Promise.all([get(), get()]);
  expect(fetcher).toHaveBeenCalledTimes(1);
  for (const r of results) {
    expect(await r.json()).toBe(1.0583);
    expect(r.headers.get("Vercel-CDN-Cache-Control")).toContain("31536000");
  }
});
it("rejects invalid calendar dates without contacting ECB", async () => {
  const fetcher = jest.spyOn(global, "fetch");
  expect((await get("2024-02-31")).status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
});
it("never caches errors and allows recovery", async () => {
  jest
    .spyOn(global, "fetch")
    .mockResolvedValueOnce(new Response("busy", { status: 429 }))
    .mockResolvedValueOnce(Response.json({}))
    .mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"))
    .mockResolvedValueOnce(valid());
  for (const status of [502, 502, 504, 200]) {
    const r = await get();
    expect(r.status).toBe(status);
    if (!r.ok) expect(r.headers.get("Cache-Control")).toBe("no-store");
  }
});
