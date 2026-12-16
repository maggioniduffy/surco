"use client";

import { useState } from "react";
import { HeaderView } from "../../components/header/Header";
import { Footer } from "../../components/layout/Footer";
import {
  type FieldMapProps,
  FieldMapView,
} from "../../components/map/FieldMap";
import { DateScrubberView } from "../../components/scrubber/DateScrubber";
import { ActionsView } from "../../components/side/Actions";
import { MetricGridView } from "../../components/side/MetricGrid";
import { SeasonChartView } from "../../components/side/SeasonChart";
import { StatusHeadlineView } from "../../components/side/StatusHeadline";
import { dayMs } from "../../components/side/season";
import { WaterBalanceBarsView } from "../../components/side/WaterBalanceBars";
import type { AlertSettings, Field, Observation } from "../../lib/api";
import type { Metric } from "../../lib/store";

const fields = [
  { id: "north", name: "North pivot" },
  { id: "south", name: "South pivot" },
];
const date = (start: string, offset: number) =>
  new Date(Date.parse(start) + offset * dayMs).toISOString().slice(0, 10);
const observations = [2022, 2023, 2024, 2025, 2026].flatMap((year) =>
  Array.from({ length: 24 }, (_, i): Observation => {
    const usable = i % 5 !== 2;
    const moisture = 0.16 + 0.13 * Math.sin(i / 4) + (year - 2024) * 0.04;
    return {
      obs_date: date(`${year}-07-03`, i * 7),
      usable,
      valid_fraction: usable ? 0.98 : 0.32,
      ndvi_mean: usable ? moisture + 0.27 : null,
      ndmi_mean: usable ? moisture : null,
      scene_ids: [],
      processing_baseline: "",
      n_pixels: 100,
    };
  }),
);
const weeks = [12, 18, 5, 36, 30, 0, 7, 14].map((rain, i) => ({
  start: date("2026-10-23", i * 7),
  crop_need_mm: 24 + i * 2,
  rain_mm: rain,
}));
function boundary(east: number, north: number): Field["geom"] {
  const x = -63.937,
    y = -31.075;
  return {
    type: "Polygon",
    coordinates: [
      [
        [x, y],
        [east, y],
        [east, north],
        [x, north],
        [x, y],
      ],
    ],
  };
}
const field = {
  name: "North pivot",
  area_ha: 52,
  geom: boundary(-63.93, -31.068),
};
const maps: Record<
  string,
  Pick<FieldMapProps, "drawMode" | "draft" | "status" | "createError">
> = {
  drawing: { drawMode: "drawing", draft: null, status: "empty" },
  naming: { drawMode: "naming", draft: field.geom, status: "empty" },
  small: {
    drawMode: "naming",
    draft: boundary(-63.9369, -31.0749),
    status: "empty",
  },
  invalid: {
    drawMode: "naming",
    draft: field.geom,
    status: "empty",
    createError: true,
  },
  submitting: { drawMode: "submitting", draft: field.geom, status: "loading" },
  loading: { drawMode: "idle", draft: null, status: "loading" },
  noImage: { drawMode: "idle", draft: null, status: "noImage" },
  error: { drawMode: "idle", draft: null, status: "error" },
  ready: { drawMode: "idle", draft: null, status: "ready" },
};
function noop() {}
export function States() {
  const [settings, setSettings] = useState<AlertSettings>({
    enabled: false,
    threshold: "drier",
  });
  const [selectedId, onSelect] = useState("north");
  const [selectedDate, setDate] = useState("2026-12-11");
  const [metric, onMetric] = useState<Metric>("ndmi");
  const header = { fields, selectedId, onSelect, onAdd: noop, onRetry: noop };
  const season = { observations, selectedDate, season: 2026, onRetry: noop };
  const chart = { ...season, metric, onMetric };
  const scrubber = { ...season, onSelect: setDate };
  return (
    <main className="mx-auto flex max-w-page flex-col gap-block px-page-padding-mobile py-block sm:px-page-padding">
      <HeaderView {...header} loading fields={[]} selectedId={null} />
      <HeaderView {...header} error />
      <HeaderView {...header} fields={[]} selectedId={null} />
      <HeaderView {...header} disabled />
      <div className="pb-28">
        <HeaderView {...header} />
      </div>
      <div className="grid gap-block lg:grid-cols-2">
        {Object.entries(maps).map(([key, props]) => (
          <div
            key={key}
            className="relative min-h-map-mobile min-w-0 overflow-hidden rounded-map bg-map sm:min-h-map"
          >
            <FieldMapView
              {...props}
              field={field}
              onCancel={noop}
              onDraft={noop}
              onRetry={noop}
              onSubmit={noop}
            />
          </div>
        ))}
      </div>
      <DateScrubberView {...scrubber} state="loading" />
      <DateScrubberView {...scrubber} observations={[]} />
      <DateScrubberView {...scrubber} state="error" />
      <DateScrubberView {...scrubber} />
      <div className="grid gap-block lg:grid-cols-2">
        <StatusHeadlineView
          status={{
            headline_key: "drier",
            z: -1.3,
            past_seasons: 4,
            driest_sector: {
              label: "north-east",
              ndmi_mean: 0.12,
              field_mean: 0.2,
            },
          }}
          triggered="drier"
        />
        <StatusHeadlineView
          status={{
            headline_key: "slightly_drier",
            z: -0.7,
            past_seasons: 3,
            driest_sector: null,
          }}
        />
        <StatusHeadlineView
          status={{
            headline_key: "usual",
            z: 0,
            past_seasons: 4,
            driest_sector: null,
          }}
        />
        <StatusHeadlineView
          status={{
            headline_key: "not_enough_history",
            z: null,
            past_seasons: 1,
            driest_sector: null,
          }}
        />
        <StatusHeadlineView state="loading" />
        <StatusHeadlineView state="empty" />
        <MetricGridView loading />
        <MetricGridView
          observation={observations.find((o) => o.obs_date === selectedDate)}
          water={{
            estimated_need_mm: 5.5,
            estimated_need_m3_ha: 55,
            rain_last_7_days_mm: 3,
          }}
        />
        <SeasonChartView {...chart} />
        <SeasonChartView {...chart} observations={observations.slice(-48)} />
        <SeasonChartView {...chart} observations={[]} />
        <SeasonChartView {...chart} state="loading" />
        <SeasonChartView {...chart} state="error" />
        <WaterBalanceBarsView loading />
        <WaterBalanceBarsView />
        <WaterBalanceBarsView
          water={{
            weekly: weeks,
            shortfall_since: "2026-10-23",
            total_shortfall_mm: 132,
          }}
        />
        <ActionsView observations={[]} />
        <ActionsView
          observations={observations}
          alert={{ settings, save: async (next) => setSettings(next) }}
        />
      </div>
      <Footer />
    </main>
  );
}
