import { expect, it } from "vitest";
import { latestClearDate, useFieldStore } from "./store";

it("starts without a field or date and clears the date on field change", () => {
  const state = useFieldStore.getState();
  expect(state).toMatchObject({
    selectedFieldId: null,
    selectedDate: null,
    metric: "ndmi",
    drawMode: "idle",
  });
  state.setSelectedDate("2026-12-11");
  state.setSelectedFieldId("field");
  expect(useFieldStore.getState()).toMatchObject({
    selectedFieldId: "field",
    selectedDate: null,
  });
});
it("defaults to the latest usable date regardless of ordering", () => {
  expect(latestClearDate([])).toBeNull();
  expect(
    latestClearDate([
      { obs_date: "2026-12-11", usable: true },
      { obs_date: "2026-12-12", usable: false },
      { obs_date: "2026-12-09", usable: true },
    ]),
  ).toBe("2026-12-11");
});
