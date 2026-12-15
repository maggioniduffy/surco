"use client";

import {
  QueryClient,
  QueryClientProvider,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { createElement, type ReactNode, useState } from "react";
import { api, type DateRange } from "./api";

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient());
  return createElement(QueryClientProvider, { client }, children);
}

type FieldId = string | null;
export const queryKeys = {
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
