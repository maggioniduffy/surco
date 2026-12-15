import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import type { Observation } from "../../lib/api";
import { copy } from "../../lib/copy";
import { useFieldStore } from "../../lib/store";
import { DateScrubber, DateScrubberView } from "../scrubber/DateScrubber";
import { ActionsView, observationsCsv } from "./Actions";
import { MetricGridView } from "./MetricGrid";
import { SeasonChart, SeasonChartView } from "./SeasonChart";
import { StatusHeadline, StatusHeadlineView } from "./StatusHeadline";
import {
  shortfall,
  WaterBalanceBars,
  WaterBalanceBarsView,
} from "./WaterBalanceBars";

function observation(obs_date: string, value: number | null): Observation {
  return {
    obs_date,
    usable: value !== null,
    valid_fraction: value === null ? 0.5 : 0.98,
    ndvi_mean: value,
    ndmi_mean: value,
    scene_ids: [],
    processing_baseline: "",
    n_pixels: 1,
  };
}
const first = observation("2026-07-01", 0.4);
const cloudy = observation("2026-10-02", null);
const last = { ...observation("2026-12-11", 0.634), ndmi_mean: 0.278 };
const observations = [last, cloudy, first, observation("2026-06-30", 0.3)];
vi.mock("../../lib/queries", () => ({
  useField: () => ({ data: { backfill_status: "done" } }),
  useObservations: () => ({ data: observations }),
}));
afterEach(() => {
  cleanup();
  useFieldStore.setState(useFieldStore.getInitialState());
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("current season ticks skip disabled clouds and rove with selection", async () => {
  vi.setSystemTime(new Date("2026-12-15"));
  const user = userEvent.setup();
  useFieldStore.getState().setSelectedDate(last.obs_date);
  render(<DateScrubber fieldId="field" />);
  const group = within(screen.getByRole("group", { name: copy.images }));
  expect(group.getAllByRole("button")).toHaveLength(3);
  const start = group.getByRole("button", { name: "Jul 1, 98% clear" });
  const end = group.getByRole("button", {
    name: "Dec 11, 98% clear",
    pressed: true,
  });
  expect(
    group
      .getByRole("button", { name: "Oct 2, too cloudy to use" })
      .matches(":disabled"),
  ).toBe(true);
  screen.getByText("98% of the field clear");
  screen.getByText("Dec 11, 2026");
  await user.tab();
  expect(document.activeElement).toBe(end);
  for (const [key, target, date] of [
    ["ArrowLeft", start, first],
    ["ArrowRight", end, last],
    ["Home", start, first],
    ["End", end, last],
  ] as const) {
    await user.keyboard(`{${key}}`);
    expect(document.activeElement).toBe(target);
    expect(group.getByRole("button", { pressed: true })).toBe(target);
    expect(
      group.getAllByRole("button").filter((b) => b.tabIndex === 0),
    ).toEqual([target]);
    expect(useFieldStore.getState().selectedDate).toBe(date.obs_date);
  }
  await user.click(start);
  expect(useFieldStore.getState().selectedDate).toBe(first.obs_date);
});
test.each([
  ["loading", copy.loading],
  ["empty", copy.noImage],
  ["error", copy.loadError],
] as const)("observation views show %s", async (state, label) => {
  const retry = vi.fn();
  const props = { observations: [], selectedDate: null, state, onRetry: retry };
  render(
    <>
      <DateScrubberView {...props} onSelect={vi.fn()} />
      <SeasonChartView {...props} metric="ndvi" onMetric={vi.fn()} />
    </>,
  );
  expect(screen.getAllByText(label)).toHaveLength(2);
  if (state === "error") {
    for (const button of screen.getAllByRole("button", { name: copy.tryAgain }))
      await userEvent.click(button);
    expect(retry).toHaveBeenCalledTimes(2);
  }
});
test("cloud-only season keeps ticks with no chart", () => {
  const props = { observations: [cloudy], selectedDate: null, season: 2026 };
  render(
    <>
      <DateScrubberView {...props} onSelect={vi.fn()} />
      <SeasonChartView {...props} metric="ndvi" onMetric={vi.fn()} />
    </>,
  );
  expect(
    screen
      .getByRole("button", { name: copy.cloudyTick(cloudy.obs_date) })
      .matches(":disabled"),
  ).toBe(true);
  expect(screen.queryByRole("img")).toBeNull();
});
test("chart metric follows keyboard, line alone with sparse history", async () => {
  vi.setSystemTime(new Date("2026-12-15"));
  render(<SeasonChart fieldId="field" />);
  screen.getByRole("img", { name: copy.seasonLabel("ndmi") });
  expect(screen.getByRole("img").querySelector("title")).toBeNull();
  expect(screen.queryByText(copy.usualRange)).toBeNull();
  expect(screen.getByRole("table").querySelectorAll("tbody tr")).toHaveLength(
    2,
  );
  const user = userEvent.setup();
  await user.tab();
  await user.keyboard("{ArrowLeft}");
  expect(useFieldStore.getState().metric).toBe("ndvi");
  screen.getByRole("img", { name: copy.seasonLabel("ndvi") });
});
test.each([
  [-1, 4, "Drier than usual for this time of year", "1.0 standard deviations"],
  [-0.5, 3, "Slightly drier than usual", "0.5 standard deviations"],
  [0, 2, "Within the usual range", "last two seasons"],
  [0, 1, "Not enough history to compare yet", "Surco compares"],
] as const)("headline for z=%s and %s seasons", (z, seasons, title, text) => {
  render(<StatusHeadlineView z={z} seasons={seasons} />);
  const heading = screen.getByRole("heading", { level: 1, name: title });
  expect(heading.classList.contains("text-dry-text")).toBe(z <= -0.5);
  expect(document.querySelector("p")?.textContent).toContain(text);
});
test("metrics use two decimals and only seven complete days including selection", () => {
  const weather = Array.from({ length: 9 }, (_, i) => ({
    day: `2026-12-${String(i + 4).padStart(2, "0")}`,
    precip_mm: i,
  }));
  const { rerender } = render(
    <MetricGridView observation={last} weather={weather} />,
  );
  screen.getByText("0.63");
  screen.getByText("0.28");
  screen.getByText("28");
  screen.getByText(copy.millimeters);
  screen.getByText("Not available yet");
  rerender(<MetricGridView observation={last} weather={weather.slice(2)} />);
  expect(screen.queryByText(copy.millimeters)).toBeNull();
});
test("phase seven panels have no manufactured values", () => {
  render(
    <>
      <StatusHeadline fieldId="field" />
      <WaterBalanceBars fieldId="field" />
    </>,
  );
  expect(screen.queryByRole("img")).toBeNull();
  screen.getByRole("heading", { level: 2, name: copy.waterTitle });
  screen.getByRole("heading", { level: 1, name: "Field status unavailable" });
  expect(screen.getAllByText("—")).toHaveLength(2);
  expect(screen.getByText("Field status unavailable").className).toContain(
    "sr-only",
  );
  expect(document.body.textContent).not.toMatch(/\d/);
});
test("weekly surpluses never offset shortfalls", () => {
  const weeks = [
    { date: "2026-10-23", need: 7, rain: 2 },
    { date: "2026-10-30", need: 1, rain: 12 },
    { date: "2026-11-06", need: 4, rain: 2 },
  ];
  expect(shortfall(weeks)).toBe(7);
  render(<WaterBalanceBarsView weeks={weeks} />);
  screen.getByText("Shortfall since Oct 23: 7 mm");
  expect(
    screen.getByRole("img", { name: copy.waterTitle }).querySelector("title"),
  ).toBeNull();
  expect(screen.getByRole("img").querySelectorAll("rect")).toHaveLength(6);
  screen.getByText(copy.cropNeed);
  screen.getByText(copy.rain);
});
test("alert explains disabled state, CSV requires observations and preserves empty readings", async () => {
  const { rerender } = render(<ActionsView observations={[]} />);
  const alert = screen.getByRole("button", { name: copy.setAlert });
  expect(alert.matches(":disabled")).toBe(true);
  expect(
    document.getElementById(alert.getAttribute("aria-describedby") ?? "")
      ?.textContent,
  ).toBeTruthy();
  const csv = screen.getByRole("button", { name: copy.downloadCsv });
  expect(csv.matches(":disabled")).toBe(true);
  rerender(<ActionsView observations={[last, cloudy]} />);
  expect(observationsCsv([last, cloudy])).toBe(
    "date,ndvi,ndmi,valid_fraction\r\n2026-12-11,0.634,0.278,0.98\r\n2026-10-02,,,0.5\r\n",
  );
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:observations");
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  await userEvent.click(csv);
  expect(click).toHaveBeenCalledOnce();
});

test("native scrolling reveals the selected tick without paging controls", async () => {
  vi.setSystemTime(new Date("2026-12-15"));
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(908);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(335);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      if (!(this instanceof HTMLButtonElement))
        return new DOMRect(0, 0, 335, 52);
      const offset = this.getAttribute("aria-label")?.startsWith("Dec")
        ? 890
        : 8;
      const scroll = this.closest("fieldset")?.parentElement?.scrollLeft ?? 0;
      return new DOMRect(offset - scroll, 0, 8, 52);
    },
  );
  useFieldStore.getState().setSelectedDate(last.obs_date);
  render(<DateScrubber fieldId="field" />);
  const group = screen.getByRole("group", { name: copy.images });
  const selected = () => within(group).getByRole("button", { pressed: true });
  function expectVisible() {
    const bounds = selected().getBoundingClientRect();
    expect(bounds.left).toBeGreaterThanOrEqual(0);
    expect(bounds.right).toBeLessThanOrEqual(335);
  }
  expectVisible();
  expect(screen.getAllByRole("button")).toEqual(
    within(group).getAllByRole("button"),
  );
  selected().focus();
  for (const key of ["ArrowLeft", "ArrowRight"]) {
    await userEvent.keyboard(`{${key}}`);
    expect(document.activeElement).toBe(selected());
    expectVisible();
  }
});
