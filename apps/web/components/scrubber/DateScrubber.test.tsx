import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { DateScrubberView } from "./DateScrubber";

afterEach(cleanup);

test("each narrow tick owns a full touch target around a thin bar", async () => {
  const onSelect = vi.fn();
  const observations = ["2026-07-01", "2026-07-02"].map((obs_date) => ({
    obs_date,
    usable: true,
    valid_fraction: 1,
    ndvi_mean: 0.4,
    ndmi_mean: 0.2,
    scene_ids: [],
    processing_baseline: "",
    n_pixels: 1,
  }));
  render(
    <DateScrubberView
      observations={observations}
      selectedDate="2026-07-02"
      season={2026}
      onSelect={onSelect}
    />,
  );
  const buttons = screen.getAllByRole("button");
  for (const button of buttons) {
    expect(button.classList.contains("min-w-target")).toBe(true);
    expect(button.classList.contains("split:min-w-0")).toBe(true);
    expect(
      button.querySelector("span")?.classList.contains("split:w-full"),
    ).toBe(true);
    await userEvent.click(button);
  }
  expect(onSelect.mock.calls).toEqual([["2026-07-01"], ["2026-07-02"]]);
});
