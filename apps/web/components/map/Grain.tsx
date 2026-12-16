import type { CanvasSource, Map as LibreMap } from "maplibre-gl";
import { useLayoutEffect, useRef } from "react";
import type { Grid } from "../../lib/api";
import { decodeGrid, drawGrain } from "./grain-field";

export function Grain({
  map,
  grid,
  visible,
}: {
  map: LibreMap | null;
  grid: Grid;
  visible: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const painted = useRef<Grid | null>(null);
  const source = useRef<CanvasSource | undefined>(undefined);

  useLayoutEffect(() => {
    const node = canvas.current;
    if (!node) return;
    if (painted.current !== grid) {
      drawGrain(node, decodeGrid(grid));
      painted.current = grid;
    }
    if (!map) return;
    if (source.current) {
      source.current.setCoordinates(grid.bounds);
      // pause uploads the new pixels synchronously before disabling animation.
      source.current.play();
      source.current.pause();
      return;
    }
    map.addSource("grain", {
      type: "canvas",
      canvas: node,
      coordinates: grid.bounds,
      animate: false,
    });
    map.addLayer(
      {
        id: "grain",
        type: "raster",
        source: "grain",
        paint: { "raster-resampling": "nearest", "raster-fade-duration": 0 },
      },
      map.getLayer("field") ? "field" : undefined,
    );
    source.current = map.getSource<CanvasSource>("grain");
  }, [map, grid]);

  useLayoutEffect(() => {
    map?.setLayoutProperty("grain", "visibility", visible ? "visible" : "none");
  }, [map, visible]);

  useLayoutEffect(
    () => () => {
      source.current = undefined;
      if (map?.getLayer("grain")) map.removeLayer("grain");
      if (map?.getSource("grain")) map.removeSource("grain");
    },
    [map],
  );

  return (
    <canvas
      ref={canvas}
      hidden={!!map || !visible}
      tabIndex={-1}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full bg-map object-contain text-field-ring"
    />
  );
}
