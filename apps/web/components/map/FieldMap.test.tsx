import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { api, type Field } from "../../lib/api";
import { copy } from "../../lib/copy";
import { QueryProvider } from "../../lib/queries";
import { useFieldStore } from "../../lib/store";
import { validateBoundary } from "./boundary";
import { FieldMap, FieldMapView } from "./FieldMap";

vi.mock("./MapCanvas", () => ({
  MapCanvas: ({
    editing,
    onDraft,
  }: {
    editing: boolean;
    onDraft: (shape: Field["geom"]) => void;
  }) =>
    editing ? (
      <button type="button" onClick={() => onDraft(draft)}>
        Finish polygon
      </button>
    ) : null,
}));
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  useFieldStore.setState(useFieldStore.getInitialState());
});
function square(size: number): Field["geom"] {
  return {
    type: "Polygon",
    coordinates: [
      [
        [0, 0],
        [0, size],
        [size, size],
        [size, 0],
        [0, 0],
      ],
    ],
  };
}
const draft = square(0.001);
const props = {
  draft,
  onDraft: vi.fn(),
  onCancel: vi.fn(),
  onSubmit: vi.fn(),
  onRetry: vi.fn(),
  status: "ready" as const,
  drawMode: "idle" as const,
  field: { name: "West", area_ha: 12, geom: draft },
};
test("one hectare minimum uses geographic area", () => {
  expect(validateBoundary(square(0.00089))).toBe(copy.fieldTooSmall);
  expect(validateBoundary(square(0.00091))).toBeNull();
});
test("rejects open and intersecting boundaries", () => {
  expect(
    validateBoundary({
      type: "Polygon",
      coordinates: [
        [
          [0, 0],
          [1, 1],
          [1, 0],
          [0, 1],
          [0, 0],
        ],
      ],
    }),
  ).toBe(copy.createError);
  expect(
    validateBoundary({
      ...draft,
      coordinates: [
        [
          [0, 0],
          [1, 1],
          [1, 0],
          [0, 1],
        ],
      ],
    }),
  ).toBe(copy.createError);
});
test("ready map shows field and legend, drawing replaces overlays with hint", () => {
  const { rerender } = render(<FieldMapView {...props} />);
  for (const text of [
    "West",
    copy.area(12),
    copy.bare,
    copy.dense,
    copy.missingGrain,
  ])
    screen.getByText(text);
  rerender(<FieldMapView {...props} drawMode="drawing" />);
  screen.getByText(copy.drawHint);
  expect(screen.queryByText(copy.bare)).toBeNull();
});
test("name form rejects small fields and submits edited geometry with trimmed name", async () => {
  const user = userEvent.setup();
  const { rerender } = render(
    <FieldMapView {...props} drawMode="naming" draft={square(0.0001)} />,
  );
  await user.type(
    screen.getByRole("textbox", { name: copy.fieldName }),
    " East {Enter}",
  );
  screen.getByText(copy.fieldTooSmall);
  expect(props.onSubmit).not.toHaveBeenCalled();
  rerender(<FieldMapView {...props} drawMode="naming" />);
  await user.click(screen.getByRole("button", { name: copy.addField }));
  expect(props.onSubmit).toHaveBeenCalledWith({ name: "East", geom: draft });
});
test("naming can be cancelled", async () => {
  const user = userEvent.setup();
  render(<FieldMapView {...props} drawMode="naming" />);
  await user.click(screen.getByRole("button", { name: copy.cancel }));
  expect(props.onCancel).toHaveBeenCalledOnce();
});
test.each([
  ["loading", copy.loading],
  ["noImage", copy.noImage],
] as const)("%s replaces legend", (status, caption) => {
  render(<FieldMapView {...props} status={status} />);
  screen.getByText(caption);
  expect(screen.queryByText(copy.bare)).toBeNull();
});
test("submitting hides the form before backfill starts", () => {
  render(<FieldMapView {...props} drawMode="submitting" />);
  expect(screen.queryByText(copy.loading)).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
});
test("image error offers retry", async () => {
  const user = userEvent.setup();
  render(<FieldMapView {...props} status="error" />);
  screen.getByText(copy.loadError);
  await user.click(screen.getByRole("button", { name: copy.tryAgain }));
  expect(props.onRetry).toHaveBeenCalledOnce();
});

const created: Field = {
  ...props.field,
  id: "west",
  backfill_status: "pending",
  backfill_error: null,
  utm_epsg: 32720,
};
test("successful creation selects the new field and ends drawing", async () => {
  const user = userEvent.setup();
  vi.spyOn(api, "fields").mockResolvedValue([]);
  const post = vi.spyOn(api, "createField").mockResolvedValue(created);
  useFieldStore.getState().setDrawMode("drawing");
  render(
    <QueryProvider>
      <FieldMap fieldId={null} />
    </QueryProvider>,
  );
  await user.click(screen.getByText("Finish polygon"));
  await user.type(screen.getByRole("textbox"), "West{Enter}");
  await waitFor(() =>
    expect(useFieldStore.getState().selectedFieldId).toBe("west"),
  );
  expect(post).toHaveBeenCalledWith(
    { name: "West", geom: draft },
    expect.anything(),
  );
  expect(useFieldStore.getState().drawMode).toBe("idle");
});
test("failed backfill retries and refetches field status", async () => {
  const user = userEvent.setup();
  vi.spyOn(api, "fields").mockResolvedValue([created]);
  const fetchField = vi
    .spyOn(api, "field")
    .mockResolvedValueOnce({ ...created, backfill_status: "failed" })
    .mockResolvedValue({ ...created, backfill_status: "done" });
  vi.spyOn(api, "observations").mockResolvedValue([]);
  const post = vi.spyOn(api, "backfill").mockResolvedValue(created);
  render(
    <QueryProvider>
      <FieldMap fieldId="west" />
    </QueryProvider>,
  );
  await user.click(await screen.findByText(copy.tryAgain));
  await screen.findByText(copy.noImage);
  expect(post).toHaveBeenCalledWith("west", expect.anything());
  expect(fetchField.mock.calls.length).toBeGreaterThan(1);
});

const observations = [1, 2, 3, 4].map((day) => ({
  obs_date: `2026-01-0${day}`,
  usable: day !== 2,
  scene_ids: [],
  processing_baseline: "",
  n_pixels: 1,
  valid_fraction: day === 2 ? 0 : 1,
}));
function showMap(day: number) {
  vi.spyOn(api, "fields").mockResolvedValue([created]);
  vi.spyOn(api, "field").mockResolvedValue({
    ...created,
    backfill_status: "done",
  });
  vi.spyOn(api, "observations").mockResolvedValue(observations);
  useFieldStore.setState({ selectedDate: `2026-01-0${day}` });
  render(
    <QueryProvider>
      <FieldMap fieldId="west" />
    </QueryProvider>,
  );
}
const pixel = {
  width: 1,
  height: 1,
  ndvi: "AAAAAA==",
  inside: "AQ==",
  validPct: 100,
  bounds: [
    [0, 1],
    [1, 1],
    [1, 0],
    [0, 0],
  ],
} satisfies Omit<import("../../lib/api").Grid, "date">;
test("prefetches only adjacent usable observations and reuses the grid on selection", async () => {
  const fetchGrid = vi
    .spyOn(api, "grid")
    .mockImplementation(async (_, date) => ({ ...pixel, date }));
  showMap(3);
  await waitFor(() => expect(fetchGrid).toHaveBeenCalledTimes(3));
  expect(fetchGrid.mock.calls).toEqual(
    [3, 1, 4].map((day) => ["west", `2026-01-0${day}`]),
  );
  await screen.findByText(copy.bare);
  act(() => useFieldStore.getState().setSelectedDate("2026-01-01"));
  screen.getByText(copy.bare);
  expect(fetchGrid).toHaveBeenCalledTimes(3);
});
test("a cloudy selection never requests grain", async () => {
  const grid = vi.spyOn(api, "grid");
  showMap(2);
  await screen.findByText(copy.noImage);
  expect(grid).not.toHaveBeenCalled();
});
test("grid errors retry the selected image without restarting backfill", async () => {
  const backfill = vi.spyOn(api, "backfill");
  const grid = vi
    .spyOn(api, "grid")
    .mockRejectedValueOnce(new Error())
    .mockImplementation(async (_, date) => ({ ...pixel, date }));
  showMap(4);
  await userEvent.click(await screen.findByText(copy.tryAgain));
  await screen.findByText(copy.bare);
  expect(grid.mock.calls.slice(0, 2)).toEqual([
    ["west", "2026-01-04"],
    ["west", "2026-01-04"],
  ]);
  expect(backfill).not.toHaveBeenCalled();
});

test("only a running backfill announces satellite fetching", async () => {
  vi.spyOn(api, "fields").mockResolvedValue([created]);
  vi.spyOn(api, "field").mockResolvedValue({
    ...created,
    backfill_status: "running",
  });
  render(
    <QueryProvider>
      <FieldMap fieldId="west" />
    </QueryProvider>,
  );
  expect(screen.queryByText(copy.loading)).toBeNull();
  await screen.findByText(copy.loading);
});

test("an uncached grid names the selected date on the map ground", async () => {
  vi.spyOn(api, "grid").mockImplementation(() => new Promise(() => {}));
  showMap(3);
  const caption = await screen.findByText("Loading the map for Jan 3, 2026.");
  expect(caption.getAttribute("role")).toBe("status");
  expect(caption.classList.contains("text-muted")).toBe(true);
  expect(caption.classList.contains("bg-surface")).toBe(false);
  expect(screen.queryByText(copy.loading)).toBeNull();
});

test("idle controls default to map with grain and remember each choice on remount", async () => {
  const user = userEvent.setup();
  const { unmount } = render(<FieldMapView {...props} />);
  screen.getByRole("group", { name: "Base map" });
  screen.getByRole("button", { name: "Map", pressed: true });
  const grain = screen.getByRole("button", {
    name: "NDVI grain",
    pressed: true,
  });
  await user.click(
    screen.getByRole("button", { name: "Satellite", pressed: false }),
  );
  screen.getByText(copy.bare);
  await user.click(grain);
  expect(screen.queryByText(copy.bare)).toBeNull();
  expect(localStorage.getItem("surco.basemap")).toBe("satellite");
  expect(localStorage.getItem("surco.grain")).toBe("false");
  unmount();
  const { rerender } = render(<FieldMapView {...props} />);
  screen.getByRole("button", { name: "Satellite", pressed: true });
  expect(screen.queryByText(copy.bare)).toBeNull();
  await user.click(
    screen.getByRole("button", { name: "NDVI grain", pressed: false }),
  );
  screen.getByText(copy.bare);
  await user.click(screen.getByRole("button", { name: "Map" }));
  expect(localStorage.getItem("surco.basemap")).toBe("map");
  expect(localStorage.getItem("surco.grain")).toBe("true");
  for (const mode of ["drawing", "naming", "submitting"] as const) {
    rerender(<FieldMapView {...props} drawMode={mode} />);
    expect(screen.queryByRole("group", { name: "Base map" })).toBeNull();
    expect(screen.queryByRole("button", { name: "NDVI grain" })).toBeNull();
  }
});
