import { expect, test } from "vitest";
import { seasonDay, seasonSeries } from "./season";

function row(obs_date: string, value: number | null, usable = true) {
  return { obs_date, usable, ndvi_mean: value, ndmi_mean: value };
}
test("July to June calendar alignment survives leap years and New Year", () => {
  expect(seasonDay("2024-07-01")).toBe(0);
  expect(seasonDay("2024-03-01")).toBe(seasonDay("2025-03-01"));
  expect(seasonDay("2025-01-01") - seasonDay("2024-12-31")).toBe(1);
});
test("line includes only clear, measured dates in season sorted by date", () => {
  const { points, band } = seasonSeries(
    [
      row("2027-06-30", 0.5),
      row("2027-07-01", 0.1),
      row("2026-07-01", 0.2),
      row("2026-09-01", null),
      row("2026-10-02", 0.6, false),
      row("2026-06-30", 0.2),
    ],
    "ndvi",
    2026,
  );
  expect(points.map((p) => p.value)).toEqual([0.2, 0.5]);
  expect(band).toEqual([]);
});
const rows = [
  row("2026-12-11", 0.4),
  row("2025-12-04", 0.1),
  row("2025-12-18", 0.3),
  row("2024-12-11", 0.4),
  row("2023-12-11", 0.8),
  row("2023-12-19", 0.9),
  row("2021-12-11", 0.9),
  row("2022-12-11", 0.1, false),
];
function bounds(metric: "ndvi" | "ndmi", data = rows) {
  return seasonSeries(data, metric, 2026).band.find(
    (b) => b.day === seasonDay("2026-12-11"),
  );
}
test("NDVI uses min/max across seasonal means in inclusive seven-day windows with sparse history", () => {
  expect(bounds("ndvi")).toMatchObject({ low: 0.2, high: 0.8 });
});
test("NDMI uses population SD and NDVI follows with four seasons", () => {
  expect(bounds("ndmi")?.low).toBeCloseTo(0.21722, 4);
  expect(bounds("ndmi")?.high).toBeCloseTo(0.71611, 4);
  expect(bounds("ndvi", [...rows, row("2022-12-11", 0.6)])?.low).toBeCloseTo(
    0.27639,
    4,
  );
});
