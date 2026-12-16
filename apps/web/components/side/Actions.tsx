"use client";

import { useId } from "react";
import type { Observation } from "../../lib/api";
import { copy } from "../../lib/copy";
import { useAlerts, useObservations, useSetAlerts } from "../../lib/queries";
import { PillButton } from "../ui/PillButton";
import { AlertDialog, type AlertDialogProps } from "./AlertDialog";

const csv = {
  filename: "observations.csv",
  columns: "date,ndvi,ndmi,valid_fraction",
};

export function observationsCsv(rows: readonly Observation[]) {
  return [
    csv.columns,
    ...rows.map((row) =>
      [row.obs_date, row.ndvi_mean, row.ndmi_mean, row.valid_fraction].join(
        ",",
      ),
    ),
    "",
  ].join("\r\n");
}

function download(rows: readonly Observation[]) {
  const link = document.createElement("a");
  link.download = csv.filename;
  link.href = URL.createObjectURL(
    new Blob([observationsCsv(rows)], { type: "text/csv;charset=utf-8" }),
  );
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
}

export type ActionsProps = {
  observations: readonly Observation[];
  alert?: AlertDialogProps;
};
export function ActionsView({ observations, alert }: ActionsProps) {
  const description = useId();
  return (
    <div className="flex flex-wrap gap-inner">
      {alert ? (
        <AlertDialog {...alert} />
      ) : (
        <>
          <PillButton variant="alert" disabled aria-describedby={description}>
            {copy.setAlert}
          </PillButton>
          <span className="sr-only" id={description}>
            {copy.unavailable}
          </span>
        </>
      )}
      <PillButton
        variant="ghost"
        disabled={!observations.length}
        onClick={() => download(observations)}
      >
        {copy.downloadCsv}
      </PillButton>
    </div>
  );
}

function FieldActions({ fieldId }: { fieldId: string }) {
  const { data } = useObservations(fieldId);
  const { data: settings } = useAlerts(fieldId);
  const mutation = useSetAlerts(fieldId);
  return (
    <ActionsView
      observations={data ?? []}
      alert={
        settings
          ? {
              settings,
              save: mutation.mutateAsync,
              pending: mutation.isPending,
            }
          : undefined
      }
    />
  );
}
export function Actions({ fieldId }: { fieldId: string | null }) {
  return fieldId ? (
    <FieldActions key={fieldId} fieldId={fieldId} />
  ) : (
    <ActionsView observations={[]} />
  );
}
