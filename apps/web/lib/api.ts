import type { components } from "./schema";

type Schema = components["schemas"];
export type Status = Schema["Status"];
export type WaterBalance = Schema["WaterBalance"];
export type Alert = Schema["Alert"];
export type AlertSettings = Schema["Settings"];
export type Field = Schema["Farm"];
export type NewField = Schema["NewField"];
export type Observation = Schema["Observation"];
export type Weather = Schema["Weather"];
export type Grid = Schema["Grid"];
export type DateRange = { from?: string; to?: string };

/** HTTP failures retain FastAPI's detail, including structured validation errors. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: unknown,
  ) {
    super(typeof detail === "string" ? detail : `HTTP ${status}`);
    this.name = "ApiError";
  }
}

// Accept either an API origin or the versioned base, with same-origin fallback.
const base = (process.env.NEXT_PUBLIC_API_URL ?? "")
  .replace(/\/$/, "")
  .replace(/\/api\/v1$/, "");
async function send(path: string, options?: RequestInit) {
  const response = await fetch(`${base}/api/v1/fields${path}`, options);
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      body && typeof body === "object" && "detail" in body
        ? body.detail
        : response.statusText,
    );
  }
  return response;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await send(path, options);
  return response.json();
}

function fieldPath(id: string) {
  return `/${encodeURIComponent(id)}`;
}

function dates(range: DateRange = {}) {
  const params = new URLSearchParams();
  if (range.from) params.set("from", range.from);
  if (range.to) params.set("to", range.to);
  return params.size ? `?${params}` : "";
}

/** Dates are ISO calendar days. Grid failures surface as ApiError (404, 409, 422, 429). */
export const api = {
  fields: () => request<Field[]>(""),
  field: (id: string) => request<Field>(fieldPath(id)),
  createField: (field: NewField) =>
    request<Field>("", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(field),
    }),
  deleteField: async (id: string) => {
    await send(fieldPath(id), { method: "DELETE" });
  },
  backfill: (id: string) =>
    request<Field>(`${fieldPath(id)}/backfill`, { method: "POST" }),
  observations: (id: string, range?: DateRange) =>
    request<Observation[]>(`${fieldPath(id)}/observations${dates(range)}`),
  weather: (id: string, range?: DateRange) =>
    request<Weather[]>(`${fieldPath(id)}/weather${dates(range)}`),
  status: (id: string, date: string) =>
    request<Status>(`${fieldPath(id)}/status?date=${encodeURIComponent(date)}`),
  waterBalance: (id: string) =>
    request<WaterBalance>(`${fieldPath(id)}/water-balance`),
  alerts: (id: string) => request<Alert>(`${fieldPath(id)}/alerts`),
  setAlerts: (id: string, settings: AlertSettings) =>
    request<Alert>(`${fieldPath(id)}/alerts`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    }),
  grid: (id: string, date: string) =>
    request<Grid>(`${fieldPath(id)}/grid?date=${encodeURIComponent(date)}`),
};
