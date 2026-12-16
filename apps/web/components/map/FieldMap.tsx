"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api, type Field, type Grid, type NewField } from "../../lib/api";
import { copy } from "../../lib/copy";
import {
  queryKeys,
  useCreateField,
  useField,
  useFields,
  useGrid,
  useObservations,
} from "../../lib/queries";
import { type DrawMode, useFieldStore } from "../../lib/store";
import { PillButton } from "../ui/PillButton";
import { type Boundary, validateBoundary } from "./boundary";
import { type Basemap, MapCanvas } from "./MapCanvas";

export type FieldMapProps = {
  grid?: Grid;
  loadingDate?: string;
  field?: Pick<Field, "name" | "area_ha" | "geom">;
  status: "empty" | "loading" | "noImage" | "error" | "ready";
  drawMode: DrawMode;
  draft: Boundary | null;
  createError?: boolean;
  onDraft: (geom: Boundary) => void;
  onCancel: () => void;
  onSubmit: (field: NewField) => void;
  onRetry: () => void;
};

export function NdviLegend() {
  return (
    <div className="flex flex-col gap-2 text-caption text-muted">
      <div className="ndvi-legend h-2 w-50 rounded-tick" aria-hidden="true" />
      <div className="flex w-50 justify-between">
        <span>{copy.bare}</span>
        <span>{copy.dense}</span>
      </div>
      <span>{copy.missingGrain}</span>
    </div>
  );
}

function DrawControls({
  drawMode,
  draft,
  onCancel,
  onSubmit,
  createError,
}: FieldMapProps) {
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const naming = drawMode === "naming";
  const error = naming && draft ? validateBoundary(draft) : null;
  useEffect(() => {
    if (naming) input.current?.focus();
  }, [naming]);
  useEffect(() => {
    if (drawMode === "submitting") return;
    function cancel(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }
    document.addEventListener("keydown", cancel);
    return () => document.removeEventListener("keydown", cancel);
  }, [onCancel, drawMode]);
  if (drawMode === "submitting") return null;
  const cancel = (
    <PillButton variant="secondary" onClick={onCancel}>
      {copy.cancel}
    </PillButton>
  );
  return (
    <div className="pointer-events-none absolute inset-x-6 top-5.5 flex flex-wrap items-center gap-inner text-label">
      {naming ? (
        <form
          className="pointer-events-auto flex flex-wrap items-center gap-inner"
          onSubmit={(event) => {
            event.preventDefault();
            if (draft && !error && name.trim())
              onSubmit({ name: name.trim(), geom: draft });
          }}
        >
          <input
            ref={input}
            required
            className="min-h-target min-w-0 max-w-full rounded-pill border border-line bg-surface px-switcher text-control"
            aria-label={copy.fieldName}
            placeholder={copy.fieldName}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <PillButton
            type="submit"
            variant="primary"
            disabled={!name.trim() || !!error || !draft}
          >
            {copy.addField}
          </PillButton>
          {cancel}
          {(error || createError) && (
            <p
              role="alert"
              className="pointer-events-none basis-full bg-surface"
            >
              {error ?? copy.createError}
            </p>
          )}
        </form>
      ) : (
        <>
          <p role="status" className="bg-surface">
            {copy.drawHint}
          </p>
          <div className="pointer-events-auto">{cancel}</div>
        </>
      )}
    </div>
  );
}

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage may be blocked. Keep the choice for this session.
  }
}

export function FieldMapView(props: FieldMapProps) {
  const { field, drawMode, status, draft, onDraft, onRetry } = props;
  const idle = drawMode === "idle";
  const submitting = drawMode === "submitting";
  const overlayRef = useRef<HTMLDivElement>(null);
  const [basemap, setBasemap] = useState<Basemap>("map");
  const [showGrain, setShowGrain] = useState(true);
  useEffect(() => {
    try {
      setBasemap(
        localStorage.getItem("surco.basemap") === "satellite"
          ? "satellite"
          : "map",
      );
      setShowGrain(localStorage.getItem("surco.grain") !== "false");
    } catch {
      // Defaults also work without browser storage.
    }
  }, []);
  const satellite = basemap === "satellite";
  const caption =
    idle && status === "loading"
      ? props.loadingDate
        ? copy.loadingMap(props.loadingDate)
        : copy.loading
      : idle && status === "noImage"
        ? copy.noImage
        : idle && status === "error"
          ? copy.loadError
          : null;
  return (
    <section
      aria-label={copy.map}
      className="@container absolute inset-0 isolate"
    >
      <MapCanvas
        basemap={basemap}
        showGrain={showGrain}
        overlayRef={overlayRef}
        grid={idle && status === "ready" ? props.grid : undefined}
        outline={idle ? field?.geom : submitting ? draft : undefined}
        editing={!idle && !submitting}
        draft={draft}
        onDraft={onDraft}
      />
      {idle && (
        <div className="pointer-events-none absolute inset-x-6 top-5.5 flex flex-wrap items-start justify-between gap-2">
          {field && (
            <div
              className={`flex min-w-0 flex-col gap-0.5 ${satellite ? "rounded-tick bg-map px-2" : ""}`}
            >
              <span className="wrap-anywhere text-control font-semibold">
                {field.name}
              </span>
              <span className="text-label text-muted">
                {copy.area(field.area_ha)}
              </span>
            </div>
          )}
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            {/* biome-ignore lint/a11y/useSemanticElements: Group pressed buttons outside a form. */}
            <div
              role="group"
              aria-label={copy.basemap}
              className="pointer-events-auto flex rounded-pill bg-map"
            >
              {(["map", "satellite"] as const).map((choice) => (
                <PillButton
                  key={choice}
                  variant={basemap === choice ? "primary" : "ghost"}
                  className="px-2!"
                  aria-pressed={basemap === choice}
                  onClick={() => {
                    setBasemap(choice);
                    remember("surco.basemap", choice);
                  }}
                >
                  {choice === "map" ? copy.basemapMap : copy.basemapSatellite}
                </PillButton>
              ))}
            </div>
            <PillButton
              variant={showGrain ? "primary" : "secondary"}
              className="pointer-events-auto px-2!"
              aria-pressed={showGrain}
              onClick={() => {
                setShowGrain(!showGrain);
                remember("surco.grain", String(!showGrain));
              }}
            >
              {copy.grainToggle}
            </PillButton>
          </div>
        </div>
      )}
      {!idle && <DrawControls {...props} />}
      <div
        ref={overlayRef}
        className={`pointer-events-none absolute inset-x-6 bottom-0 ${satellite ? "pb-40 @xs:pb-32 @xl:pb-22" : "pb-22 @xs:pb-16 @xl:pb-5.5"}`}
      >
        <div
          className={`min-h-map-legend ${satellite && (caption || (showGrain && status === "ready")) ? "w-fit rounded-tick bg-map p-2" : ""}`}
        >
          {idle && showGrain && status === "ready" && <NdviLegend />}
          {caption && (
            <div className="flex flex-wrap items-center gap-inner">
              <p role="status" className="text-label text-muted">
                {caption}
              </p>
              {status === "error" && (
                <PillButton
                  variant="secondary"
                  className="pointer-events-auto"
                  onClick={onRetry}
                >
                  {copy.tryAgain}
                </PillButton>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function FieldMap({ fieldId }: { fieldId: string | null }) {
  const fields = useFields();
  const field = useField(fieldId);
  const images = useObservations(fieldId);
  const create = useCreateField();
  const client = useQueryClient();
  const retry = useMutation({
    mutationFn: api.backfill,
    onSuccess: async (updated, id) => {
      client.setQueryData(queryKeys.field(id), updated);
      await client.invalidateQueries({ queryKey: queryKeys.field(id) });
      await client.invalidateQueries({ queryKey: queryKeys.observations(id) });
    },
  });
  const { drawMode, setDrawMode, setSelectedFieldId, selectedDate } =
    useFieldStore();
  const [draft, setDraft] = useState<Boundary | null>(null);
  function reset() {
    setDraft(null);
    create.reset();
    setDrawMode("idle");
  }
  function submit(data: NewField) {
    setDrawMode("submitting");
    create.mutate(data, {
      onSuccess: (created) => {
        setSelectedFieldId(created.id);
        reset();
      },
      onError: () => setDrawMode("naming"),
    });
  }
  const dates =
    images.data
      ?.filter((row) => row.usable)
      .map((row) => row.obs_date)
      .sort() ?? [];
  const date = selectedDate ?? dates.at(-1) ?? null;
  const grid = useGrid(
    drawMode === "idle" && field.data?.backfill_status === "done"
      ? fieldId
      : null,
    date,
    dates,
  );
  function status(): FieldMapProps["status"] {
    if (!fieldId) return "empty";
    if (retry.isPending && retry.variables === fieldId) return "empty";
    if (field.isError || field.data?.backfill_status === "failed")
      return "error";
    if (field.data?.backfill_status === "running") return "loading";
    if (field.data?.backfill_status !== "done") return "empty";
    if (images.isError) return "error";
    if (!images.data) return "empty";
    if (!date || !dates.includes(date)) return "noImage";
    if (grid.isError) return "error";
    return grid.data ? "ready" : "loading";
  }
  return (
    <FieldMapView
      field={field.data ?? fields.data?.find((item) => item.id === fieldId)}
      status={status()}
      loadingDate={
        field.data?.backfill_status === "done" ? (date ?? undefined) : undefined
      }
      grid={grid.data}
      drawMode={drawMode}
      draft={draft}
      onDraft={(geom) => {
        setDraft(geom);
        setDrawMode("naming");
      }}
      createError={create.isError}
      onCancel={reset}
      onSubmit={submit}
      onRetry={() => {
        if (field.isError) void field.refetch();
        else if (fieldId && field.data?.backfill_status === "failed")
          retry.mutate(fieldId);
        else if (images.isError) void images.refetch();
        else if (grid.isError) void grid.refetch();
      }}
    />
  );
}
