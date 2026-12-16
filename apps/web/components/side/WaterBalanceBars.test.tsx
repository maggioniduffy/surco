import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
