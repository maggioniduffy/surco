import {
  type GeoJSONStoreFeatures,
  ValidateMinAreaSquareMeters,
  ValidateNotSelfIntersecting,
} from "terra-draw";
import type { NewField } from "../../lib/api";
import { copy } from "../../lib/copy";

export type Boundary = NewField["geom"];

/** Drawing creates a single exterior ring. Check the edited snapshot again before POST. */
export function validateBoundary(geometry: Boundary): string | null {
  const [ring] = geometry.coordinates;
  const first = ring?.[0];
  const last = ring?.at(-1);
  if (
    geometry.coordinates.length !== 1 ||
    !ring ||
    ring.length < 4 ||
    !first ||
    !last ||
    first[0] !== last[0] ||
    first[1] !== last[1] ||
    ring.some(([lng, lat]) => !(Math.abs(lng) <= 180 && Math.abs(lat) <= 90)) ||
    new Set(ring.slice(1).map((point) => point.join(","))).size !==
      ring.length - 1
  )
    return copy.createError;
  const feature: GeoJSONStoreFeatures = {
    type: "Feature",
    geometry,
    properties: {},
  };
  if (!ValidateNotSelfIntersecting(feature).valid) return copy.createError;
  return ValidateMinAreaSquareMeters(feature, 10000).valid
    ? null
    : copy.fieldTooSmall;
}
