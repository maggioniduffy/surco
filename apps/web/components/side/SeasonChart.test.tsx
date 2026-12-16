import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { SeasonChartView } from "./SeasonChart";

afterEach(cleanup);

const props = {
  observations: [
    ["2026-07-01", -0.24],
    ["2026-07-10", -0.15],
    ["2025-07-01", 0.1],
    ["2024-07-01", 0.3],
  ].map(([date, value]) => ({
    obs_date: String(date),
    usable: true,
    valid_fraction: 1,
    ndvi_mean: 0.4,
    ndmi_mean: Number(value),
    scene_ids: [],
    processing_baseline: "",
    n_pixels: 1,
  })),
  selectedDate: "2026-07-01",
  season: 2026,
  onMetric: vi.fn(),
};

test("hover snaps to the nearest date and shows only available history", () => {
  const { rerender } = render(<SeasonChartView {...props} metric="ndmi" />);
  const chart = screen.getByRole("img");
  vi.spyOn(chart, "getBoundingClientRect").mockReturnValue(
    new DOMRect(100, 0, 220, 95),
  );
  fireEvent.pointerMove(chart, { clientX: 126 });
  const tooltip = screen.getByRole("tooltip");
  expect(tooltip.textContent).toContain("Jul 1");
  expect(tooltip.textContent).toContain("-0.24");
  expect(tooltip.textContent).toContain("0.10 – 0.30");
  expect(chart.querySelectorAll("line")).toHaveLength(3);
  fireEvent.pointerMove(chart, { clientX: 130 });
  expect(tooltip.textContent).toContain("Jul 10");
  expect(tooltip.textContent).not.toContain("0.10 – 0.30");
  rerender(<SeasonChartView {...props} metric="ndvi" />);
  fireEvent.pointerMove(chart, { clientX: 130 });
  expect(screen.getByRole("tooltip").textContent).toContain("0.40");
  fireEvent.pointerLeave(chart);
  expect(screen.queryByRole("tooltip")).toBeNull();
  expect(chart.querySelectorAll("line")).toHaveLength(1);
  expect(props.onMetric).not.toHaveBeenCalled();
});

test("only readings beyond the floor get a caret and retain their true value", () => {
  const observations = props.observations.slice(0, 2).map((row, index) => ({
    ...row,
    ndmi_mean: index === 0 ? -0.47 : -0.4,
  }));
  render(
    <SeasonChartView {...props} observations={observations} metric="ndmi" />,
  );
  const chart = screen.getByRole("img");
  expect(chart.querySelectorAll("polygon")).toHaveLength(1);
  expect(chart.querySelectorAll("circle")).toHaveLength(1);
  expect(screen.getByRole("table").textContent).toContain("-0.47");
});

test("low vegetation and moisture readings remain distinct above the floor", () => {
  const observations = props.observations.map((row, index) => ({
    ...row,
    ndvi_mean: index % 2 ? 0.08 : 0.03,
  }));
  const { rerender } = render(
    <SeasonChartView {...props} observations={observations} metric="ndvi" />,
  );
  const chart = screen.getByRole("img");
  function checkHeights() {
    const dots = chart.querySelectorAll("circle");
    expect(dots).toHaveLength(2);
    expect(Number(dots.item(0).getAttribute("cy"))).toBeLessThan(
      Number(dots.item(1).getAttribute("cy")),
    );
  }
  checkHeights();
  rerender(<SeasonChartView {...props} metric="ndmi" />);
  checkHeights();
});

test("the season axis follows the selected metric and its range", () => {
  const { rerender } = render(<SeasonChartView {...props} metric="ndvi" />);
  for (const label of ["NDVI", "0", "0.5", "1"]) screen.getByText(label);
  rerender(<SeasonChartView {...props} metric="ndmi" />);
  for (const label of ["NDMI", "-0.4", "0.1", "0.6"]) screen.getByText(label);
  expect(screen.queryByText("NDVI")).toBeNull();
});
