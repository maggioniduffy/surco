"use client";

import { type CSSProperties, useLayoutEffect, useRef } from "react";
import { copy, formatDate, formatMonth } from "../../lib/copy";
import { latestClearDate, useFieldStore } from "../../lib/store";
import {
  type ObservationProps,
  ObservationState,
  useSeasonData,
} from "../side/ObservationState";
import { currentSeason, seasonYear } from "../side/season";

export type DateScrubberProps = ObservationProps & {
  onSelect: (date: string) => void;
};

export function DateScrubberView({
  observations,
  selectedDate,
  season = currentSeason(),
  state,
  onRetry,
  onSelect,
}: DateScrubberProps) {
  const ticks = observations
    .filter((row) => seasonYear(row.obs_date) === season)
    .sort((a, b) => a.obs_date.localeCompare(b.obs_date));
  const clear = ticks.filter((row) => row.usable);
  const latest = latestClearDate(ticks);
  const selected =
    clear.find((row) => row.obs_date === selectedDate) ??
    clear.find((row) => row.obs_date === latest);
  const active = selected?.obs_date;
  const viewport = useRef<HTMLDivElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());

  const visibleTicks = !state || state === "ready" ? ticks.length : 0;
  useLayoutEffect(() => {
    const container = viewport.current;
    const tick = active && buttons.current.get(active);
    if (!container || !tick || !visibleTicks) return;

    // Scroll only the shared tick and month row, never the page on load.
    const reveal = () => {
      const box = container.getBoundingClientRect();
      const bounds = tick.getBoundingClientRect();
      if (bounds.right >= box.right || bounds.left <= box.left) {
        container.scrollLeft +=
          bounds.left - box.left + (bounds.width - box.width) / 2;
      }
    };
    reveal();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(reveal);
    observer.observe(container);
    return () => observer.disconnect();
  }, [active, visibleTicks]);

  if (!visibleTicks)
    return <ObservationState state={state} onRetry={onRetry} />;

  // Adjacent targets share edges on narrow screens. Both rows shrink together
  // on desktop, where gaps take at most a fifth of each slot.
  const rowStyle = {
    "--desktop-gap": `min(var(--spacing-segment-gap), 20% / ${ticks.length})`,
  } as CSSProperties;
  const rowLayout =
    "mx-[calc(2*var(--spacing-segment-gap))] flex split:mr-block split:grid split:grid-flow-col split:auto-cols-fr split:gap-(--desktop-gap)";
  const slot = "min-w-target flex-1 split:min-w-0";

  return (
    <section className="min-w-0">
      {selected ? (
        <div className="flex flex-wrap items-baseline justify-between gap-inner">
          <time className="text-selected-date" dateTime={selected.obs_date}>
            {formatDate(selected.obs_date)}
          </time>
          <span className="text-label text-muted">
            {copy.dateCaption(selected.valid_fraction)}
          </span>
        </div>
      ) : (
        <ObservationState state="empty" />
      )}
      <div ref={viewport} className="min-w-0 overflow-x-auto">
        <fieldset
          aria-label={copy.images}
          style={rowStyle}
          className={`${rowLayout} h-[calc(4*var(--spacing-inner)+var(--spacing-segment-gap))] items-end pt-inner box-content`}
        >
          {ticks.map((row) => {
            const date = row.obs_date;
            const pressed = date === active;
            return (
              <button
                key={date}
                type="button"
                ref={(node) => {
                  if (node) buttons.current.set(date, node);
                  else buttons.current.delete(date);
                }}
                disabled={!row.usable}
                aria-label={
                  row.usable
                    ? copy.clearTick(date, row.valid_fraction)
                    : copy.cloudyTick(date)
                }
                aria-pressed={pressed}
                tabIndex={pressed ? 0 : -1}
                className={`${slot} ${row.usable ? "group" : ""} flex h-full items-end justify-center rounded-tick`}
                onClick={() => onSelect(date)}
                onKeyDown={(event) => {
                  const i = clear.indexOf(row);
                  let next: typeof row | undefined;
                  switch (event.key) {
                    case "Home":
                      next = clear[0];
                      break;
                    case "End":
                      next = clear.at(-1);
                      break;
                    case "ArrowLeft":
                      next = clear[i - 1];
                      break;
                    case "ArrowRight":
                      next = clear[i + 1];
                      break;
                    default:
                      return;
                  }
                  event.preventDefault();
                  if (next) {
                    buttons.current.get(next.obs_date)?.focus();
                    onSelect(next.obs_date);
                  }
                }}
              >
                <span
                  className={[
                    "w-[calc(2*var(--spacing-segment-gap))] split:w-full origin-bottom rounded-tick",
                    "motion-safe:transition-transform motion-safe:duration-(--duration-tick) motion-safe:ease-tick motion-safe:group-hover:scale-y-(--scale-tick)",
                    !row.usable
                      ? "h-[calc(5*var(--spacing-segment-gap))] border-[length:calc(var(--spacing-track)/2)] border-tick-cloud"
                      : pressed
                        ? "h-full bg-water"
                        : "h-[calc(3*var(--spacing-inner))] bg-tick-idle",
                  ].join(" ")}
                />
              </button>
            );
          })}
        </fieldset>
        <div
          aria-hidden="true"
          style={rowStyle}
          className={`${rowLayout} pt-inner text-caption text-muted`}
        >
          {ticks.map((row, index) => (
            <div key={row.obs_date} className={slot}>
              {row.obs_date.slice(0, 7) !==
                ticks[index - 1]?.obs_date.slice(0, 7) && (
                <span className="mx-auto block w-fit split:mx-0">
                  {formatMonth(row.obs_date)}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function DateScrubber({ fieldId }: { fieldId: string | null }) {
  const data = useSeasonData(fieldId);
  const onSelect = useFieldStore((s) => s.setSelectedDate);
  return <DateScrubberView {...data} onSelect={onSelect} />;
}
