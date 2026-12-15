"use client";

import { useId } from "react";
import type { Observation } from "../../lib/api";
import { copy } from "../../lib/copy";
import { useObservations } from "../../lib/queries";
import { PillButton } from "../ui/PillButton";

import { pendingCopy } from "./Unavailable";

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

export type ActionsProps = { observations: readonly Observation[] };
export function ActionsView({ observations }: ActionsProps) {
  const description = useId();
  return (
    <div className="flex flex-wrap gap-inner">
      <PillButton variant="alert" disabled aria-describedby={description}>
        {copy.setAlert}
      </PillButton>
      <span className="sr-only" id={description}>
        {pendingCopy.unavailable}
      </span>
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

export function Actions({ fieldId }: { fieldId: string | null }) {
  const { data } = useObservations(fieldId);
  return <ActionsView observations={data ?? []} />;
}
