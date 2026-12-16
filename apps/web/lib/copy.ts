import type { Metric } from "./store";

const words = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
];
export function numberWord(value: number) {
  return words[value] ?? String(value);
}

// Calendar days from the API must stay on the same date west of UTC.
const selected = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const short = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const month = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
});
export const formatDate = (date: string) => selected.format(new Date(date));
export const formatShortDate = (date: string) => short.format(new Date(date));
export const formatMonth = (date: string) => month.format(new Date(date));

/** Phase 07 supplies the z-score and decides whether a sector qualifies. */
export function statusHeadline(
  z: number,
  seasons: number,
  driestSector?: string,
): { headline: string; color: "ink" | "dry-text"; paragraph: string } {
  if (seasons < 2)
    return {
      headline: "Not enough history to compare yet",
      color: "ink",
      paragraph:
        "Surco compares each week with past seasons. Once this field has two seasons of images, you'll see how this one compares.",
    };
  const comparison = `the same week in the last ${numberWord(seasons)} seasons.`;
  if (z <= -0.5)
    return {
      headline:
        z <= -1
          ? "Drier than usual for this time of year"
          : "Slightly drier than usual",
      color: "dry-text",
      paragraph: `Canopy moisture is ${Math.abs(z).toFixed(1)} standard deviations below ${comparison}${driestSector ? ` The ${driestSector} sector is driest.` : ""}`,
    };
  return {
    headline: "Within the usual range",
    color: "ink",
    paragraph: `Canopy moisture is close to ${comparison}`,
  };
}

const metrics = { ndvi: "Vegetation", ndmi: "Moisture" } as const;
const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

/** Pass obs_date and valid_fraction directly from an observation. */
export const copy = {
  brand: "Surco",
  fields: "Fields",
  selectField: "Select field",
  addField: "Add field",
  fieldAdded: "Field added",
  fieldName: "Field name",
  cancel: "Cancel",
  area: (hectares: number) => `${hectares.toFixed(hectares < 10 ? 1 : 0)} ha`,
  planted: (date: string) => `planted ${formatShortDate(date)}`,
  map: "Field map",
  bare: "Bare or dry",
  dense: "Dense, green",
  missingGrain: "Missing grain is cloud or shadow",
  drawHint: "Click to place corners. Double-click to finish.",
  loadingMap: (date: string) => `Loading the map for ${formatDate(date)}.`,
  loading: "Fetching satellite images for this field. This can take a minute.",
  noImage: "No cloud-free image yet. Sentinel-2 passes every few days.",
  loadError: "Couldn't load images for this field.",
  fieldsError: "Couldn't load fields.",
  createError: "Couldn't add this field. Check the boundary and try again.",
  tryAgain: "Try again",
  fieldTooSmall:
    "This field is smaller than 1 ha. Draw a larger area so there are enough 10 m pixels.",
  missing: "—",
  unavailable: "Not available yet",
  status: {
    empty: "Field status unavailable",
    loading: "Loading field status",
  },
  images: "Satellite images this season",
  dateCaption: (fraction: number) => `${percent(fraction)} of the field clear`,
  clearTick: (date: string, fraction: number) =>
    `${formatShortDate(date)}, ${percent(fraction)} clear`,
  cloudyTick: (date: string) => `${formatShortDate(date)}, too cloudy to use`,
  vegetation: "Vegetation (NDVI)",
  moisture: "Canopy moisture (NDMI)",
  waterNeed: "Water need per day",
  rainLastWeek: "Rain, last 7 days",
  millimeters: "mm",
  axisName: { ndvi: "NDVI", ndmi: "NDMI" },
  volumePerHectare: "m³/ha",
  seasonTitle: "This season against the last four",
  metrics,
  seasonLabel: (metric: Metric) =>
    `${metrics[metric]} this season against the last four seasons`,
  thisSeason: "This season",
  usualRange: "Usual range, last four seasons",
  date: "Date",
  metric: "Metric",
  waterTitle: "Weekly water need and rain",
  cropNeed: "Crop need",
  rain: "Rain",
  shortfall: (date: string, mm: number) =>
    `Shortfall since ${formatShortDate(date)}: ${mm} mm`,
  setAlert: "Set a dryness alert",
  alertSet: "Alert set",
  downloadCsv: "Download CSV",
  footer:
    "Estimates from Sentinel-2 L2A and Open-Meteo. Canopy moisture (NDMI) describes the leaves, not the water in the soil.",
} as const;
