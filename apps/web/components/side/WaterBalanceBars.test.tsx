import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { WaterBalanceBarsView } from "./WaterBalanceBars";

afterEach(cleanup);

test("the weekly axis shows millimeters scaled to the largest reading", () => {
  const weeks = [
    { start: "2026-10-23", crop_need_mm: 10, rain_mm: 5 },
    { start: "2026-10-30", crop_need_mm: 4, rain_mm: 40 },
  ];
  const { rerender } = render(
    <WaterBalanceBarsView
      water={{
        weekly: weeks,
        shortfall_since: "2026-10-23",
        total_shortfall_mm: 5,
      }}
    />,
  );
  for (const label of ["mm", "0", "20", "40"]) screen.getByText(label);
  expect(screen.getByRole("img").querySelectorAll("rect")).toHaveLength(4);
  rerender(<WaterBalanceBarsView />);
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.queryByText("mm")).toBeNull();
});

test("weekly gaps leave the other bar visible and the tooltip distinguishes zero from missing", () => {
  render(
    <WaterBalanceBarsView
      water={{
        weekly: [{ start: "2026-10-23", crop_need_mm: null, rain_mm: 0 }],
        shortfall_since: "2026-10-23",
        total_shortfall_mm: null,
      }}
    />,
  );
  const chart = screen.getByRole("img");
  expect(chart.querySelectorAll("rect")).toHaveLength(1);
  expect(screen.queryByText(/Estimated shortfall since/)).toBeNull();
  vi.spyOn(chart, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 476, 130),
  );
  fireEvent.pointerMove(chart, { clientX: 60 });
  const tooltip = screen.getByRole("tooltip");
  expect(tooltip.textContent).toContain(
    "Crop need, estimated: Not available yet",
  );
  expect(tooltip.textContent).toContain("Rain: 0 mm");
  fireEvent.pointerLeave(chart);
  expect(screen.queryByRole("tooltip")).toBeNull();
});

test("weekly dates are centered under the first and last bar pairs", () => {
  const weekly = Array.from({ length: 8 }, (_, i) => ({
    start: new Date(Date.UTC(2026, 9, 13 + i * 7)).toISOString().slice(0, 10),
    crop_need_mm: 10,
    rain_mm: 5,
  }));
  render(
    <WaterBalanceBarsView
      water={{
        weekly,
        shortfall_since: "2026-10-13",
        total_shortfall_mm: 5,
      }}
    />,
  );
  const chart = screen.getByRole("img");
  const plotLeft = 44;
  const weekWidth = 54;
  const chartWidth = Number(chart.getAttribute("viewBox")?.split(" ")[2]);
  const first = within(chart).getByText("Oct 13");
  const last = within(chart).getByText("Dec 1");
  expect(first.getAttribute("text-anchor")).toBe("middle");
  expect(last.getAttribute("text-anchor")).toBe("middle");
  expect(Number(first.getAttribute("x"))).toBe(plotLeft + weekWidth / 2);
  const lastX = Number(last.getAttribute("x"));
  expect(lastX).toBe(
    plotLeft + (weekly.length - 1) * weekWidth + weekWidth / 2,
  );
  expect(lastX).toBeLessThanOrEqual(chartWidth - weekWidth / 2);
});
