import type { Status } from "./api";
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

export const headlines = {
  drier: "Drier than usual for this time of year",
  slightly_drier: "Slightly drier than usual",
  usual: "Within the usual range",
  not_enough_history: "Not enough history to compare yet",
} satisfies Record<Status["headline_key"], string>;

export type Comparison = Pick<
  Status,
  "headline_key" | "past_seasons" | "z" | "driest_sector"
>;

export function statusHeadline({
  headline_key: key,
  past_seasons,
  z,
  driest_sector,
}: Comparison) {
  const headline = headlines[key];
  if (key === "not_enough_history")
    return {
      headline,
      color: "ink",
      paragraph:
        "Surco compares each week with past seasons. Once this field has two seasons of images, you'll see how this one compares.",
    };
  const comparison = `the same week in the last ${numberWord(past_seasons)} seasons.`;
  if (key === "usual")
    return {
      headline,
      color: "ink",
      paragraph: `Canopy moisture is close to ${comparison}`,
    };
  const sector = driest_sector
    ? ` The ${driest_sector.label} sector is driest.`
    : "";
  return {
    headline,
    color: "dry-text",
    paragraph:
      z === null
        ? null
        : `Canopy moisture is ${Math.abs(z).toFixed(1)} standard deviations below ${comparison}${sector}`,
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
  basemap: "Base map",
  basemapMap: "Map",
  basemapSatellite: "Satellite",
  grainToggle: "NDVI grain",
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
  waterNeed: "Water need per day, estimated",
  rainLastWeek: "Rain, last 7 days, estimated",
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
  cropNeed: "Crop need, estimated",
  rain: "Rain",
  shortfall: (date: string, mm: number) =>
    `Estimated shortfall since ${formatShortDate(date)}: ${mm} mm`,
  setAlert: "Set a dryness alert",
  alertWhen: "Alert me when",
  alertOptions: {
    slightly_drier: headlines.slightly_drier,
    drier: "Drier than usual",
    off: "Off",
  },
  saveAlert: "Set alert",
  alertError: "Couldn't set the alert. Try again.",
  triggered: (category: Status["category"]) =>
    `Dryness alert: ${headlines[category]}`,
  alertSet: "Alert set",
  downloadCsv: "Download CSV",
  footer:
    "Estimates from Sentinel-2 L2A and Open-Meteo. Canopy moisture (NDMI) describes the leaves, not the water in the soil.",
} as const;
