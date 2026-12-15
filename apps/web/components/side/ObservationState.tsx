import type { Observation } from "../../lib/api";
import { copy } from "../../lib/copy";
import { useField, useObservations } from "../../lib/queries";
import { useFieldStore } from "../../lib/store";
import { PillButton } from "../ui/PillButton";

export type ObservationProps = {
  observations: readonly Observation[];
  selectedDate: string | null;
  season?: number;
  state?: "loading" | "empty" | "error" | "ready";
  onRetry?: () => void;
};

export function useSeasonData(fieldId: string | null): ObservationProps {
  const selectedDate = useFieldStore((s) => s.selectedDate);
  const field = useField(fieldId);
  const query = useObservations(fieldId);
  const fieldError = field.isError || field.data?.backfill_status === "failed";
  return {
    observations: query.data ?? [],
    selectedDate,
    state: !fieldId
      ? "empty"
      : fieldError || query.isError
        ? "error"
        : query.isPending
          ? "loading"
          : "ready",
    onRetry: () => void (fieldError ? field.refetch() : query.refetch()),
  };
}

export function ObservationState({
  state,
  onRetry,
}: Pick<ObservationProps, "state" | "onRetry">) {
  return (
    <div
      className="flex flex-wrap items-center gap-inner text-label text-muted"
      aria-busy={state === "loading"}
    >
      {state === "error" ? (
        <>
          {copy.loadError}
          <PillButton variant="ghost" disabled={!onRetry} onClick={onRetry}>
            {copy.tryAgain}
          </PillButton>
        </>
      ) : state === "loading" ? (
        copy.loading
      ) : (
        copy.noImage
      )}
    </div>
  );
}
