"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as LibreMap } from "maplibre-gl";
import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  type HexColor,
  TerraDraw,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
} from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";
import type { Grid } from "../../lib/api";
import { copy } from "../../lib/copy";
import { PillButton } from "../ui/PillButton";
import type { Boundary } from "./boundary";
import { Grain } from "./Grain";

export type Basemap = "map" | "satellite";

type Props = {
  basemap: Basemap;
  showGrain: boolean;
  grid?: Grid;
  overlayRef?: RefObject<HTMLDivElement | null>;
  outline?: Boundary | null;
  editing: boolean;
  draft: Boundary | null;
  onDraft: (geom: Boundary) => void;
};

function startEditor(
  map: LibreMap,
  draft: Boundary | null,
  onDraft: Props["onDraft"],
) {
  const theme = getComputedStyle(map.getContainer());
  const water = theme.getPropertyValue("--color-water").trim() as HexColor;
  const surface = theme.getPropertyValue("--color-surface").trim() as HexColor;
  const draw = new TerraDraw({
    adapter: new TerraDrawMapLibreGLAdapter({ map }),
    modes: [
      new TerraDrawPolygonMode({
        styles: {
          fillColor: water,
          outlineColor: water,
          closingPointColor: water,
          closingPointOutlineColor: surface,
        },
      }),
      new TerraDrawSelectMode({
        keyEvents: null,
        allowManualDeselection: false,
        flags: {
          polygon: {
            feature: {
              draggable: true,
              coordinates: { draggable: true, midpoints: { draggable: true } },
            },
          },
        },
        styles: {
          selectedPolygonColor: water,
          selectedPolygonOutlineColor: water,
          selectionPointColor: water,
          selectionPointOutlineColor: surface,
          midPointColor: surface,
          midPointOutlineColor: water,
        },
      }),
    ],
  });
  draw.start();
  function edit(id: string | number) {
    draw.setMode("select");
    draw.selectFeature(id);
  }
  draw.on("finish", (id, context) => {
    const geometry = draw.getSnapshotFeature(id)?.geometry;
    if (geometry?.type !== "Polygon") return;
    const coordinates = geometry.coordinates.map((ring) =>
      ring.map(([x, y]): [number, number] => [Number(x), Number(y)]),
    );
    onDraft({ type: "Polygon", coordinates });
    if (context.mode === "polygon") edit(id);
  });
  if (draft) {
    const [result] = draw.addFeatures([
      { type: "Feature", geometry: draft, properties: { mode: "polygon" } },
    ]);
    if (result?.id !== undefined) edit(result.id);
  } else draw.setMode("polygon");
  return () => draw.stop();
}

export function MapCanvas(props: Props) {
  const [attempt, setAttempt] = useState(0);
  return (
    <MapInstance
      key={attempt}
      {...props}
      retry={() => setAttempt((value) => value + 1)}
    />
  );
}

function MapInstance({
  basemap,
  showGrain,
  grid,
  overlayRef,
  outline,
  editing,
  draft,
  onDraft,
  retry,
}: Props & { retry: () => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<LibreMap | null>(null);
  const [failed, setFailed] = useState(false);

  const report = useEffectEvent(onDraft);
  const initialDraft = useEffectEvent(() => draft);

  useEffect(() => {
    const node = container.current;
    if (!node) return;
    let disposed = false;
    let instance: LibreMap | undefined;
    let observer: ResizeObserver | undefined;
    async function mount(container: HTMLDivElement) {
      const { Map: MapLibre, setWorkerUrl } = await import("maplibre-gl");
      if (disposed) return;
      setWorkerUrl(
        new URL(
          "maplibre-gl/dist/maplibre-gl-worker.mjs",
          import.meta.url,
        ).toString(),
      );
      const view = new MapLibre({
        container,
        style:
          process.env.NEXT_PUBLIC_BASEMAP_STYLE_URL ||
          "https://tiles.openfreemap.org/styles/positron",
        center: [-64.18, -31.42],
        zoom: 9,
        attributionControl: { compact: false },
      });
      instance = view;
      let ready = false;
      view.once("load", () => {
        ready = true;
        setFailed(false);
        setMap(view);
      });
      view.on("error", (event) => {
        if (!ready && !("sourceId" in event)) setFailed(true);
      });
      observer = new ResizeObserver(() => view.resize());
      observer.observe(container);
    }
    mount(node).catch(() => {
      if (!disposed) setFailed(true);
    });
    return () => {
      disposed = true;
      observer?.disconnect();
      instance?.remove();
    };
  }, []);

  useLayoutEffect(() => {
    if (!map || editing) return;
    const canvas = map.getCanvas();
    canvas.setAttribute("aria-hidden", "true");
    canvas.tabIndex = -1;
    return () => {
      canvas.removeAttribute("aria-hidden");
      canvas.tabIndex = 0;
    };
  }, [map, editing]);

  useLayoutEffect(() => {
    if (!map || basemap !== "satellite") return;
    map.addSource("satellite", {
      type: "raster",
      tiles: [
        "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/{z}/{y}/{x}.jpg",
      ],
      tileSize: 256,
      maxzoom: 21,
      attribution:
        'EOxCloudless <a href="https://cloudless.eox.at">https://cloudless.eox.at</a> by <a href="https://eox.at">EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2025)',
    });
    map.addLayer(
      { id: "satellite", type: "raster", source: "satellite" },
      map.getLayer("grain")
        ? "grain"
        : map.getLayer("field")
          ? "field"
          : undefined,
    );
    return () => {
      map.removeLayer("satellite");
      map.removeSource("satellite");
    };
  }, [map, basemap]);

  useLayoutEffect(() => {
    if (!map || editing || basemap !== "map") return;
    const color = getComputedStyle(map.getContainer())
      .getPropertyValue("--color-map")
      .trim();
    // A cached grid can mount before this parent layout effect.
    map.addLayer(
      {
        id: "mute",
        type: "background",
        paint: { "background-color": color, "background-opacity": 0.88 },
      },
      map.getLayer("grain")
        ? "grain"
        : map.getLayer("field")
          ? "field"
          : undefined,
    );
    return () => {
      if (map.getLayer("mute")) map.removeLayer("mute");
    };
  }, [map, editing, basemap]);

  useLayoutEffect(() => {
    if (!map || !outline) return;
    const ring = outline.coordinates[0];
    if (!ring?.length) return;
    const first = ring[0];
    if (!first) return;
    const extent = [...first, ...first] as [number, number, number, number];
    for (const [x, y] of ring) {
      extent[0] = Math.min(extent[0], x);
      extent[1] = Math.min(extent[1], y);
      extent[2] = Math.max(extent[2], x);
      extent[3] = Math.max(extent[3], y);
    }
    const style = getComputedStyle(map.getContainer());
    map.addSource("field", { type: "geojson", data: outline });
    map.addLayer({
      id: "field",
      type: "line",
      source: "field",
      paint: {
        "line-color": style.color,
        "line-width":
          Number.parseFloat(
            style.getPropertyValue("--spacing-field-outline"),
          ) || 1,
      },
    });
    const padding = Number.parseFloat(
      style.getPropertyValue("--spacing-target"),
    );
    const gap = Number.parseFloat(style.getPropertyValue("--spacing-inner"));
    const overlay = overlayRef?.current;
    const fitField = () => {
      const narrow =
        map.getContainer().clientWidth <
        Number.parseFloat(style.getPropertyValue("--spacing-map"));
      map.fitBounds(extent, {
        padding: {
          left: Math.max(padding, (overlay?.offsetLeft ?? 0) + gap),
          right: padding,
          top: narrow ? 2 * padding : padding,
          bottom: Math.max(padding, (overlay?.offsetHeight ?? 0) + gap),
        },
        duration: 0,
      });
    };
    fitField();
    const observer = new ResizeObserver(fitField);
    if (overlay) observer.observe(overlay);
    map.on("resize", fitField);
    return () => {
      observer.disconnect();
      map.off("resize", fitField);
      if (map.getLayer("field")) map.removeLayer("field");
      if (map.getSource("field")) map.removeSource("field");
    };
  }, [map, outline, overlayRef]);

  useLayoutEffect(() => {
    if (map && editing) return startEditor(map, initialDraft(), report);
  }, [map, editing]);

  return (
    <>
      <div ref={container} className="h-full w-full text-field-outline" />
      {grid && (map || failed || !grid.bounds?.length) && (
        <Grain
          visible={showGrain}
          grid={grid}
          map={grid.bounds?.length ? map : null}
        />
      )}
      {failed && !grid && editing && (
        <div
          role="alert"
          className="absolute inset-x-6 top-1/2 flex flex-wrap items-center gap-inner"
        >
          <span className="bg-surface text-label">{copy.loadError}</span>
          <PillButton variant="secondary" onClick={retry}>
            {copy.tryAgain}
          </PillButton>
        </div>
      )}
    </>
  );
}
