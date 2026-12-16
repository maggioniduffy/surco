"use client";

import type { Observation, Weather } from "../../lib/api";
import { copy } from "../../lib/copy";
import { useObservations, useWeather } from "../../lib/queries";
import { useFieldStore } from "../../lib/store";
import { dayMs } from "./season";

import { Unavailable } from "./Unavailable";

type Rain = Pick<Weather, "day" | "precip_mm">;

function rainLastWeek(weather: readonly Rain[], date: string) {
  const rain = new Map(weather.map((row) => [row.day, row.precip_mm]));
  let total = 0;
  for (let offset = 0; offset < 7; offset++) {
    const day = new Date(Date.parse(date) - offset * dayMs)
      .toISOString()
      .slice(0, 10);
    const amount = rain.get(day);
    if (amount == null) return null;
    total += amount;
  }
  return Number(total.toFixed(2));
}

export type MetricGridProps = {
  observation?: Pick<Observation, "obs_date" | "ndvi_mean" | "ndmi_mean">;
  weather?: readonly Rain[];
  loading?: boolean;
};
export function MetricGridView({
  observation,
  weather = [],
  loading,
}: MetricGridProps) {
  const rain = observation ? rainLastWeek(weather, observation.obs_date) : null;
  const metrics = [
    { label: copy.vegetation, value: observation?.ndvi_mean?.toFixed(2) },
    { label: copy.moisture, value: observation?.ndmi_mean?.toFixed(2) },
    { label: copy.waterNeed, value: null },
    { label: copy.rainLastWeek, value: rain, unit: copy.millimeters },
  ];
  return (
    <dl
      aria-busy={loading}
      className="grid grid-cols-2 gap-[calc(2*var(--spacing-inner))] wide:grid-cols-4"
    >
      {metrics.map(({ label, value, unit }) => (
        <div key={label}>
          <dt className="text-label text-muted">{label}</dt>
          <dd
            className={`text-metric-mobile tabular-nums sm:text-metric ${label === copy.waterNeed ? "text-water" : "text-ink"}`}
          >
            {value == null ? (
              <Unavailable />
            ) : (
              <>
                {value}
                {unit && <span className="text-unit text-muted"> {unit}</span>}
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function MetricGrid({ fieldId }: { fieldId: string | null }) {
  const date = useFieldStore((s) => s.selectedDate);
  const observations = useObservations(fieldId);
  const observation = observations.data?.find(
    (row) => row.obs_date === date && row.usable,
  );
  const weather = useWeather(fieldId);
  return (
    <MetricGridView
      observation={observation}
      weather={weather.data}
      loading={observations.isFetching || weather.isFetching}
    />
  );
}
