import { readFileSync } from "node:fs";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { MapCanvas } from "./MapCanvas";

const { fitBounds, remove, on, off } = vi.hoisted(() => ({
  fitBounds: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
  remove: vi.fn(),
}));
const defaults = { basemap: "map", showGrain: true } as const;
const layers: string[] = [];
const removeSource = vi.fn();
const setLayoutProperty = vi.fn();
const play = vi.fn(),
  pause = vi.fn(),
  addSource = vi.fn(),
  addLayer = vi.fn(),
  init = vi.fn();
const draw = vi.hoisted(() => vi.fn());
vi.mock("./grain-field", () => ({ drawGrain: draw, decodeGrid: vi.fn() }));
vi.mock("maplibre-gl", () => ({
  setWorkerUrl: vi.fn(),
  Map: class {
    canvas = document.createElement("canvas");
    dragPan = { isEnabled: () => true, enable: vi.fn(), disable: vi.fn() };
    dragRotate = this.dragPan;
    doubleClickZoom = this.dragPan;
    constructor(private options: { container: HTMLDivElement }) {
      layers.length = 0;
      init(options);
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
    addSource = addSource;
    addLayer = (layer: { id: string }, before?: string) => {
      addLayer(layer, before);
      layers.splice(
        before ? layers.indexOf(before) : layers.length,
        0,
        layer.id,
      );
    };
    setLayoutProperty = setLayoutProperty;
    getSource = () => ({
      play,
      pause,
      setCoordinates: vi.fn(),
      setData: vi.fn(),
      updateData: vi.fn(),
    });
    getLayer = (id: string) => layers.find((layer) => layer === id);
    removeLayer = (id: string) => layers.splice(layers.indexOf(id), 1);
    removeSource = removeSource;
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
  const props = { ...defaults, onDraft, draft: null };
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
      {...defaults}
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

const grid: import("../../lib/api").Grid = {
  date: "2026-01-01",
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
};
const props = { ...defaults, editing: false, draft: null, onDraft: vi.fn() };
test("static source refreshes once per changed grid, never on idle rerenders", async () => {
  vi.clearAllMocks();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  const { rerender, unmount } = render(<MapCanvas {...props} grid={grid} />);
  try {
    await waitFor(() =>
      expect(addSource).toHaveBeenCalledWith(
        "grain",
        expect.objectContaining({ animate: false, coordinates: grid.bounds }),
      ),
    );
    const next = { ...grid, date: "2026-01-02" };
    rerender(<MapCanvas {...props} grid={next} />);
    rerender(<MapCanvas {...props} grid={next} />);
    expect(play).toHaveBeenCalledOnce();
    expect(pause).toHaveBeenCalledOnce();
    rerender(<MapCanvas {...props} grid={{ ...next, ndvi: "AACAPw==" }} />);
    expect(play).toHaveBeenCalledTimes(2);
    expect(pause).toHaveBeenCalledTimes(2);
    expect(draw).toHaveBeenCalledTimes(3);
  } finally {
    unmount();
    vi.unstubAllGlobals();
  }
});
test("failed WebGL initialization displays the same grain canvas without map errors", async () => {
  vi.clearAllMocks();
  init.mockImplementationOnce(() => {
    throw Error("No WebGL2");
  });
  const { container, rerender, unmount } = render(
    <MapCanvas {...props} grid={grid} />,
  );
  try {
    await waitFor(() =>
      expect(container.querySelector("canvas:not([hidden])")).toBeInstanceOf(
        HTMLCanvasElement,
      ),
    );
    expect(draw.mock.calls[0]?.[0]).toBe(container.querySelector("canvas"));
    expect(container.querySelector('[role="alert"]')).toBeNull();
    rerender(<MapCanvas {...props} grid={grid} showGrain={false} />);
    expect(container.querySelector("canvas")?.hidden).toBe(true);
  } finally {
    unmount();
  }
});

const css = readFileSync("app/globals.css", "utf8");
function mountMap(height = 0) {
  vi.clearAllMocks();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  const overlay = document.createElement("div");
  Object.defineProperty(overlay, "offsetHeight", { value: height });
  init.mockImplementationOnce(({ container }) => {
    container.style.cssText = css.match(/@theme\s*\{([^}]+)}/)?.[1];
  });
  return render(
    <MapCanvas
      {...props}
      overlayRef={{ current: overlay }}
      outline={{ type: "Polygon", coordinates: [grid.bounds] }}
    />,
  );
}

test("the map wash uses the original light panel tone with its edge", async () => {
  const tokens = readFileSync("../../docs/design/tokens.css", "utf8");
  const tone = tokens.match(/--color-map: (.*);/)?.[1]?.toLowerCase();
  const { unmount } = mountMap();
  try {
    await waitFor(() => expect(fitBounds).toHaveBeenCalledOnce());
    const wash = addLayer.mock.calls.find(([layer]) => layer.id === "mute");
    expect(wash?.[0].paint["background-color"].toLowerCase()).toBe(tone);
    expect(css).toContain(
      "outline: var(--spacing-map-outline) solid var(--color-map-edge)",
    );
  } finally {
    unmount();
    vi.unstubAllGlobals();
  }
});

test("MapLibre keeps expanded attribution inset with opaque muted text", async () => {
  const { unmount } = mountMap();
  try {
    await waitFor(() =>
      expect(init).toHaveBeenCalledWith(
        expect.objectContaining({ attributionControl: { compact: false } }),
      ),
    );
    const rule = css.match(
      /\.maplibregl-ctrl\.maplibregl-ctrl-attrib\s*\{([^}]+)}/,
    )?.[1];
    expect(rule).toContain("margin: var(--spacing-switcher)");
    expect(rule).toContain("color: var(--color-muted)");
  } finally {
    unmount();
    vi.unstubAllGlobals();
  }
});

test.each([85, 127, 151])(
  "fits above a legend occupying the bottom %i pixels",
  async (height) => {
    const { unmount } = mountMap(height);
    try {
      await waitFor(() => expect(fitBounds).toHaveBeenCalledOnce());
      const padding = fitBounds.mock.calls[0]?.[1].padding;
      expect(padding.bottom).toBeGreaterThan(height);
      expect(padding.left).toBeGreaterThanOrEqual(44);
    } finally {
      unmount();
      vi.unstubAllGlobals();
    }
  },
);

test("satellite replaces the wash below late grain and the outline, then releases its credit", async () => {
  const { rerender, unmount } = mountMap();
  const outline = { type: "Polygon" as const, coordinates: [grid.bounds] };
  try {
    await waitFor(() => expect(layers).toEqual(["mute", "field"]));
    rerender(<MapCanvas {...props} outline={outline} basemap="satellite" />);
    expect(layers).toEqual(["satellite", "field"]);
    const source = addSource.mock.calls.find(([id]) => id === "satellite")?.[1];
    expect(source).toMatchObject({
      type: "raster",
      tileSize: 256,
      maxzoom: 21,
      tiles: [
        "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/{z}/{y}/{x}.jpg",
      ],
    });
    expect(source.attribution.replace(/<[^>]+>/g, "")).toBe(
      "EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2025)",
    );
    rerender(
      <MapCanvas
        {...props}
        outline={outline}
        grid={grid}
        basemap="satellite"
      />,
    );
    expect(layers).toEqual(["satellite", "grain", "field"]);
    rerender(<MapCanvas {...props} outline={outline} grid={grid} />);
    expect(layers).toEqual(["mute", "grain", "field"]);
    expect(removeSource).toHaveBeenCalledWith("satellite");
    rerender(
      <MapCanvas
        {...props}
        outline={outline}
        grid={grid}
        basemap="satellite"
      />,
    );
    expect(layers).toEqual(["satellite", "grain", "field"]);
  } finally {
    unmount();
    vi.unstubAllGlobals();
  }
});

test("grain visibility changes without repainting the grid", async () => {
  const { rerender, unmount } = mountMap();
  try {
    await waitFor(() => expect(fitBounds).toHaveBeenCalledOnce());
    for (const visible of [false, true]) {
      rerender(<MapCanvas {...props} grid={grid} showGrain={visible} />);
      expect(setLayoutProperty).toHaveBeenLastCalledWith(
        "grain",
        "visibility",
        visible ? "visible" : "none",
      );
    }
    expect(draw).toHaveBeenCalledOnce();
  } finally {
    unmount();
    vi.unstubAllGlobals();
  }
});
