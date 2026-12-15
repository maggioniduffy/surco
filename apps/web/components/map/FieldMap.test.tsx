import { cleanup, render, screen, waitFor } from "@testing-library/react";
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
test("submitting shows loading without the form", () => {
  render(<FieldMapView {...props} drawMode="submitting" />);
  screen.getByText(copy.loading);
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
