import { fireEvent, render, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { MapCanvas } from "./MapCanvas";

const { fitBounds, remove, on, off } = vi.hoisted(() => ({
  fitBounds: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("maplibre-gl", () => ({
  setWorkerUrl: vi.fn(),
  Map: class {
    canvas = document.createElement("canvas");
    dragPan = { isEnabled: () => true, enable: vi.fn(), disable: vi.fn() };
    dragRotate = this.dragPan;
    doubleClickZoom = this.dragPan;
    constructor(private options: { container: HTMLDivElement }) {
      options.container.append(this.canvas);
    }
    getContainer = () => this.options.container;
    getCanvas = () => this.canvas;
    project = ({ lng, lat }: { lng: number; lat: number }) => ({
      x: Number(lng) * 1000,
      y: Number(lat) * 1000,
    });
    unproject = ({ x, y }: { x: number; y: number }) => ({
      lng: Number(x) / 1000,
      lat: Number(y) / 1000,
    });
    once = (_event: string, fn: () => void) => fn();
    on = on;
    off = off;
    addSource = vi.fn();
    addLayer = vi.fn();
    getSource = () => ({ setData: vi.fn(), updateData: vi.fn() });
    getLayer = vi.fn();
    removeLayer = vi.fn();
    removeSource = vi.fn();
    moveLayer = vi.fn();
    fitBounds = fitBounds;
    remove = remove;
  },
}));
test("MapLibre mounts once, fits the field, accepts polygon clicks through the real adapter and disposes", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  const onDraft = vi.fn();
  const props = { onDraft, draft: null };
  const { container, rerender, unmount } = render(
    <MapCanvas
      {...props}
      editing={false}
      outline={{
        type: "Polygon",
        coordinates: [
          [
            [1, 1],
            [2, 2],
            [2, 1],
            [1, 1],
          ],
        ],
      }}
    />,
  );
  try {
    await waitFor(() =>
      expect(fitBounds).toHaveBeenCalledWith([1, 1, 2, 2], expect.anything()),
    );
    rerender(<MapCanvas {...props} editing />);
    const canvas = container.querySelector("canvas");
    if (!canvas) throw Error("Map did not mount");
    for (const [clientX, clientY] of [
      [20, 20],
      [100, 20],
      [100, 100],
      [100, 100],
    ]) {
      const point = {
        clientX,
        clientY,
        pointerType: "mouse",
        button: 0,
        isPrimary: true,
      };
      fireEvent.pointerDown(canvas, point);
      fireEvent.pointerUp(canvas, point);
    }
    await waitFor(() =>
      expect(onDraft).toHaveBeenCalledWith({
        type: "Polygon",
        coordinates: [
          [
            [0.02, 0.02],
            [0.1, 0.02],
            [0.1, 0.1],
            [0.02, 0.02],
          ],
        ],
      }),
    );
    const drag = {
      pointerType: "mouse",
      button: 0,
      buttons: 1,
      isPrimary: true,
    };
    fireEvent.pointerDown(canvas, { ...drag, clientX: 100, clientY: 20 });
    fireEvent.pointerMove(canvas, { ...drag, clientX: 102, clientY: 22 });
    fireEvent.pointerMove(canvas, { ...drag, clientX: 120, clientY: 30 });
    fireEvent.pointerUp(canvas, {
      ...drag,
      buttons: 0,
      clientX: 120,
      clientY: 30,
    });
    await waitFor(() =>
      expect(onDraft).toHaveBeenLastCalledWith({
        type: "Polygon",
        coordinates: [
          [
            [0.02, 0.02],
            [0.12, 0.03],
            [0.1, 0.1],
            [0.02, 0.02],
          ],
        ],
      }),
    );
  } finally {
    unmount();
    vi.unstubAllGlobals();
  }
  expect(remove).toHaveBeenCalledOnce();
});

test("refits the outline after the map column narrows and releases the listener", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.clearAllMocks();
  const { unmount } = render(
    <MapCanvas
      editing={false}
      draft={null}
      onDraft={vi.fn()}
      outline={{
        type: "Polygon",
        coordinates: [
          [
            [1, 1],
            [2, 2],
            [2, 1],
            [1, 1],
          ],
        ],
      }}
    />,
  );
  try {
    await waitFor(() => expect(fitBounds).toHaveBeenCalledOnce());
    const resize = on.mock.calls.find(([event]) => event === "resize")?.[1];
    expect(resize).toBeTypeOf("function");
    resize();
    expect(fitBounds).toHaveBeenCalledTimes(2);
  } finally {
    unmount();
    vi.unstubAllGlobals();
  }
  expect(off).toHaveBeenCalledWith("resize", expect.any(Function));
});
