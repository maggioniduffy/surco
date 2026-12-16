import type { Observation } from "../../lib/api";
import type { Metric } from "../../lib/store";

export const dayMs = 86_400_000;
export function seasonYear(date: string) {
  return Number(date.slice(0, 4)) - (date.slice(5, 7) < "07" ? 1 : 0);
}

const calendar = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Argentina/Cordoba",
  year: "numeric",
  month: "numeric",
});

export function currentSeason() {
  const parts = calendar.formatToParts(new Date());
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  return month < 7 ? year - 1 : year;
}

// Align month/day on a July–June calendar containing Feb 29, even for non-leap years.
export function seasonDay(date: string) {
  const month = Number(date.slice(5, 7)) - 1;
  return (
    (Date.UTC(month >= 6 ? 1999 : 2000, month, Number(date.slice(8, 10))) -
      Date.UTC(1999, 6, 1)) /
    dayMs
  );
}

type Reading = Pick<
  Observation,
  "obs_date" | "usable" | "ndvi_mean" | "ndmi_mean"
>;
export type Point = { day: number; date: string; value: number };
export type Bounds = { day: number; low: number; high: number };

function mean(values: number[]) {
  return values.reduce((total, value) => total + value, 0) / values.length;
}

// For each calendar day, average clear readings within ±7 days per season.
// Weight the available seasons equally and use their population SD.
function usualRange(history: Point[][], metric: Metric): Bounds[] {
  const band: Bounds[] = [];
  for (let day = 0; day <= 365; day++) {
    const values = history.flatMap((season) => {
      const nearby = season.filter((p) => Math.abs(p.day - day) <= 7);
      return nearby.length ? [mean(nearby.map((p) => p.value))] : [];
    });
    if (values.length < 2) continue;
    if (metric === "ndvi" && values.length < 4) {
      band.push({ day, low: Math.min(...values), high: Math.max(...values) });
    } else {
      const center = mean(values);
      const spread = Math.sqrt(mean(values.map((v) => (v - center) ** 2)));
      band.push({ day, low: center - spread, high: center + spread });
    }
  }
  return band;
}

export function seasonSeries(
  rows: readonly Reading[],
  metric: Metric,
  season: number,
) {
  const points: Point[] = [];
  const history = Array.from({ length: 4 }, (): Point[] => []);
  for (const row of rows) {
    const value = metric === "ndmi" ? row.ndmi_mean : row.ndvi_mean;
    if (!row.usable || value == null) continue;
    const age = season - seasonYear(row.obs_date);
    const point = { day: seasonDay(row.obs_date), date: row.obs_date, value };
    if (age === 0) points.push(point);
    else history[age - 1]?.push(point);
  }
  points.sort((a, b) => a.day - b.day);
  return {
    points,
    band:
      history.filter((rows) => rows.length).length >= 2
        ? usualRange(history, metric)
        : [],
  };
}
