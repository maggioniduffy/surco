"use client";

import {
  QueryClient,
  QueryClientProvider,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { createElement, type ReactNode, useEffect, useState } from "react";
import { type AlertSettings, api, type DateRange } from "./api";

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient());
  return createElement(QueryClientProvider, { client }, children);
}

type FieldId = string | null;
export const queryKeys = {
  status: (id: FieldId) => ["status", id] as const,
  alerts: (id: FieldId) => ["alerts", id] as const,
  waterBalance: (id: FieldId) => ["water-balance", id] as const,
  grid: (id: FieldId, date: string | null) => ["grid", id, date] as const,
  fields: ["fields"] as const,
  field: (id: FieldId) => ["field", id] as const,
  observations: (id: FieldId, range?: DateRange) =>
    ["observations", id, range] as const,
  weather: (id: FieldId, range?: DateRange) => ["weather", id, range] as const,
};

export function useFields() {
  return useQuery({ queryKey: queryKeys.fields, queryFn: api.fields });
}

/** Successful read count starts at one. Only pending and running jobs poll. */
export function backfillInterval(status: string | undefined, reads: number) {
  if (status !== "pending" && status !== "running") return false;
  return Math.min(30000, 1000 * 2 ** Math.max(0, reads - 1));
}

/** Pass null while no field is selected. */
export function useField(id: FieldId) {
  return useQuery({
    queryKey: queryKeys.field(id),
    queryFn: id ? () => api.field(id) : skipToken,
    refetchIntervalInBackground: true,
    refetchInterval: ({ state }) =>
      backfillInterval(state.data?.backfill_status, state.dataUpdateCount),
  });
}

/** Wait for backfill before fetching time series, so early empty results aren't cached. */
export function useObservations(id: FieldId, range?: DateRange) {
  const field = useField(id);
  return useQuery({
    queryKey: queryKeys.observations(id, range),
    queryFn: id ? () => api.observations(id, range) : skipToken,
    enabled: field.data?.backfill_status === "done",
  });
}

export function useWeather(id: FieldId, range?: DateRange) {
  const field = useField(id);
  return useQuery({
    queryKey: queryKeys.weather(id, range),
    queryFn: id ? () => api.weather(id, range) : skipToken,
    enabled: field.data?.backfill_status === "done",
  });
}

/** The caller selects the returned field via setSelectedFieldId. */
export function useCreateField() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.createField,
    onSuccess: (field) => {
      client.setQueryData(queryKeys.field(field.id), field);
      return client.invalidateQueries({ queryKey: queryKeys.fields });
    },
  });
}

function gridOptions(id: FieldId, date: string | null) {
  return {
    queryKey: queryKeys.grid(id, date),
    queryFn: id && date ? () => api.grid(id, date) : skipToken,
    staleTime: 60_000,
    gcTime: 60_000,
    retry: false,
  } as const;
}

export function useGrid(id: FieldId, selected: string | null, dates: string[]) {
  const client = useQueryClient();
  const index = selected ? dates.indexOf(selected) : -1;
  const date = dates[index] ?? null;
  const previous = dates[index - 1];
  const next = dates[index + 1];
  const grid = useQuery(gridOptions(id, date));
  useEffect(() => {
    if (!id || !date || !grid.isSuccess) return;
    for (const neighbor of [previous, next]) {
      if (neighbor) void client.prefetchQuery(gridOptions(id, neighbor));
    }
  }, [client, id, date, previous, next, grid.isSuccess]);
  return grid;
}

export function useStatus(id: FieldId, date: string | null) {
  return useQuery({
    queryKey: [...queryKeys.status(id), date],
    queryFn: id && date ? () => api.status(id, date) : skipToken,
    retry: false,
    staleTime: 60_000,
  });
}
export function useWaterBalance(id: FieldId) {
  const field = useField(id);
  return useQuery({
    queryKey: queryKeys.waterBalance(id),
    queryFn: id ? () => api.waterBalance(id) : skipToken,
    enabled: field.data?.backfill_status === "done",
  });
}
export function useAlerts(id: FieldId) {
  return useQuery({
    queryKey: queryKeys.alerts(id),
    queryFn: id ? () => api.alerts(id) : skipToken,
  });
}
export function useSetAlerts(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (settings: AlertSettings) => api.setAlerts(id, settings),
    onSuccess: (saved) => {
      client.setQueryData(queryKeys.alerts(id), saved);
      void client.invalidateQueries({ queryKey: queryKeys.alerts(id) });
      void client.invalidateQueries({ queryKey: queryKeys.status(id) });
    },
  });
}
