"use client";
import type { Status } from "../../lib/api";
import { type Comparison, copy, statusHeadline } from "../../lib/copy";
import { useAlerts, useStatus } from "../../lib/queries";
import { useFieldStore } from "../../lib/store";
import { Unavailable } from "./Unavailable";

export type StatusHeadlineProps = {
  status?: Comparison;
  state?: "empty" | "loading";
  triggered?: Status["category"];
};

export function StatusHeadlineView({
  status: data,
  state = "empty",
  triggered,
}: StatusHeadlineProps) {
  const status = data
    ? statusHeadline(data)
    : {
        headline: <Unavailable label={copy.status[state]} />,
        paragraph: null,
        color: "ink",
      };
  return (
    <section
      className="flex flex-col gap-inner"
      aria-busy={state === "loading"}
    >
      {triggered && (
        <p className="text-label text-dry-text">{copy.triggered(triggered)}</p>
      )}
      <h1
        className={`font-stretch-headline text-headline-mobile sm:text-headline ${status.color === "dry-text" ? "text-dry-text" : "text-ink"}`}
      >
        {status.headline}
      </h1>
      {status.paragraph && (
        <p className="max-w-body text-body text-ink-2">{status.paragraph}</p>
      )}
    </section>
  );
}

export function StatusHeadline({ fieldId }: { fieldId: string | null }) {
  const date = useFieldStore((s) => s.selectedDate);
  const status = useStatus(fieldId, date);
  const alert = useAlerts(fieldId).data?.state;
  return (
    <StatusHeadlineView
      status={status.data}
      state={status.isLoading ? "loading" : "empty"}
      triggered={alert?.triggered ? alert.category : undefined}
    />
  );
}
