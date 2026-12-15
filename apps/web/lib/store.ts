"use client";

import { create } from "zustand";
import type { Observation } from "./api";

export type Metric = "ndvi" | "ndmi";
export type DrawMode = "idle" | "drawing" | "naming" | "submitting";

type FieldState = {
  selectedFieldId: string | null;
  selectedDate: string | null;
  metric: Metric;
  drawMode: DrawMode;
  setSelectedFieldId: (id: string | null) => void;
  setSelectedDate: (date: string | null) => void;
  setMetric: (metric: Metric) => void;
  setDrawMode: (mode: DrawMode) => void;
};

/** UI selection only. The dashboard fills in the date when observations arrive. */
export const useFieldStore = create<FieldState>()((set) => ({
  selectedFieldId: null,
  selectedDate: null,
  metric: "ndmi",
  drawMode: "idle",
  setSelectedFieldId: (id) =>
    set((state) =>
      state.selectedFieldId === id
        ? state
        : { selectedFieldId: id, selectedDate: null },
    ),
  setSelectedDate: (selectedDate) => set({ selectedDate }),
  setMetric: (metric) => set({ metric }),
  setDrawMode: (drawMode) => set({ drawMode }),
}));

/** ISO dates compare chronologically without local time conversion. */
export function latestClearDate(
  rows: readonly Pick<Observation, "obs_date" | "usable">[],
) {
  let latest: string | null = null;
  for (const row of rows) {
    if (row.usable && (!latest || row.obs_date > latest)) latest = row.obs_date;
  }
  return latest;
}
