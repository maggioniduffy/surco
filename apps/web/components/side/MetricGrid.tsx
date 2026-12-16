"use client";

import type { Observation, WaterBalance } from "../../lib/api";
import { copy } from "../../lib/copy";
import { useObservations, useWaterBalance } from "../../lib/queries";
import { useFieldStore } from "../../lib/store";

import { Unavailable } from "./Unavailable";

export type MetricGridProps = {
  observation?: Pick<Observation, "obs_date" | "ndvi_mean" | "ndmi_mean">;
  water?: Pick<
    WaterBalance,
    "estimated_need_mm" | "estimated_need_m3_ha" | "rain_last_7_days_mm"
  >;
  loading?: boolean;
};
export function MetricGridView({
  observation,
  water,
  loading,
}: MetricGridProps) {
  const volume = water?.estimated_need_m3_ha;
  const rain = water?.rain_last_7_days_mm;
  const metrics = [
    { label: copy.vegetation, value: observation?.ndvi_mean?.toFixed(2) },
    { label: copy.moisture, value: observation?.ndmi_mean?.toFixed(2) },
    {
      label: copy.waterNeed,
      value: water?.estimated_need_mm?.toFixed(1),
      unit:
        volume == null
          ? copy.millimeters
          : `${copy.millimeters}, ${volume.toFixed(0)} ${copy.volumePerHectare}`,
    },
    {
      label: copy.rainLastWeek,
      value: rain == null ? null : Number(rain.toFixed(1)),
      unit: copy.millimeters,
    },
  ];
  return (
    <dl
      aria-busy={loading}
      className="grid grid-cols-2 gap-[calc(2*var(--spacing-inner))] wide:grid-cols-4"
    >
      {metrics.map(({ label, value, unit }) => (
        <div key={label} className="row-span-2 grid grid-rows-subgrid gap-y-0">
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
  const water = useWaterBalance(fieldId);
  return (
    <MetricGridView
      observation={observation}
      water={water.data}
      loading={observations.isFetching || water.isFetching}
    />
  );
}
