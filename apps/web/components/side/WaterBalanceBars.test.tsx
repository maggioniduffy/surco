import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { WaterBalanceBarsView } from "./WaterBalanceBars";

afterEach(cleanup);

test("the weekly axis shows millimeters scaled to the largest reading", () => {
  const weeks = [
    { date: "2026-10-23", need: 10, rain: 5 },
    { date: "2026-10-30", need: 4, rain: 40 },
  ];
  const { rerender } = render(<WaterBalanceBarsView weeks={weeks} />);
  for (const label of ["mm", "0", "20", "40"]) screen.getByText(label);
  expect(screen.getByRole("img").querySelectorAll("rect")).toHaveLength(4);
  rerender(<WaterBalanceBarsView />);
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.queryByText("mm")).toBeNull();
});
