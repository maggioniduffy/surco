"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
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

  const [overflow, setOverflow] = useState(false);
  const [edges, setEdges] = useState({ start: true, end: false });

  const updateEdges = useCallback((container: HTMLDivElement) => {
    setEdges({
      start: container.scrollLeft <= 0,
      end:
        Math.ceil(container.scrollLeft + container.clientWidth) >=
        container.scrollWidth,
    });
  }, []);

  const visibleTicks = !state || state === "ready" ? ticks.length : 0;
  useLayoutEffect(() => {
    const container = viewport.current;
    if (!container || !visibleTicks) return;
    function reveal(node: HTMLDivElement) {
      // Compare with the entire row so the controls disappear once all dates fit.
      const width = node.parentElement?.clientWidth || node.clientWidth;
      setOverflow(node.scrollWidth > width);
      const tick = active && buttons.current.get(active);
      if (tick) {
        const box = node.getBoundingClientRect();
        const bounds = tick.getBoundingClientRect();
        if (bounds.right >= box.right || bounds.left <= box.left) {
          node.scrollLeft +=
            bounds.left - box.left + (bounds.width - box.width) / 2;
        }
      }
      updateEdges(node);
    }
    reveal(container);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => reveal(container));
    observer.observe(container);
    return () => observer.disconnect();
  }, [active, visibleTicks, updateEdges]);

  function page(direction: -1 | 1) {
    const container = viewport.current;
    if (!container) return;
    container.scrollLeft += direction * container.clientWidth;
    updateEdges(container);
  }

  function control(direction: -1 | 1) {
    const earlier = direction === -1;
    return (
      overflow && (
        <button
          type="button"
          aria-label={earlier ? copy.earlier : copy.later}
          disabled={earlier ? edges.start : edges.end}
          onClick={() => page(direction)}
          className="mt-inner grid size-target shrink-0 place-items-center rounded-pill text-muted disabled:text-line"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="size-inner"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d={earlier ? "M11 3 6 8l5 5" : "m5 3 5 5-5 5"} />
          </svg>
        </button>
      )
    );
  }

  if (!visibleTicks)
    return <ObservationState state={state} onRetry={onRetry} />;

  // Reserve one minimum tick on each side for focus. Shrink only the gaps
  // before paging, keeping the labels on exactly the same flex grid.
  const gap = "var(--spacing-segment-gap)";
  const free = `100cqw - ${2 * (ticks.length + 2)} * ${gap}`;
  const rowStyle = {
    gap: `clamp(${gap} / 2, (${free}) / ${Math.max(1, ticks.length - 1)}, ${gap})`,
  };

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
      <div className="flex">
        {control(-1)}
        <div
          ref={viewport}
          onScroll={(event) => updateEdges(event.currentTarget)}
          className="@container min-w-0 flex-1 overflow-x-auto"
        >
          <fieldset
            aria-label={copy.images}
            style={rowStyle}
            className="mx-[calc(2*var(--spacing-segment-gap))] flex h-[calc(4*var(--spacing-inner)+var(--spacing-segment-gap))] items-end pt-inner box-content"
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
                  className={[
                    "relative min-w-[calc(2*var(--spacing-segment-gap))] flex-1 origin-bottom rounded-tick",
                    "motion-safe:transition-transform motion-safe:duration-(--duration-tick) motion-safe:ease-tick motion-safe:enabled:hover:scale-y-(--scale-tick)",
                    !row.usable
                      ? "h-[calc(5*var(--spacing-segment-gap))] border-[length:calc(var(--spacing-track)/2)] border-tick-cloud"
                      : pressed
                        ? "h-full bg-water"
                        : "h-[calc(3*var(--spacing-inner))] bg-tick-idle before:absolute before:inset-x-0 before:bottom-0 before:min-h-target",
                  ].join(" ")}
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
                />
              );
            })}
          </fieldset>
          <div
            aria-hidden="true"
            style={rowStyle}
            className="mx-[calc(2*var(--spacing-segment-gap))] flex pt-inner text-caption text-muted"
          >
            {ticks.map((row, index) => (
              <div
                key={row.obs_date}
                className="min-w-[calc(2*var(--spacing-segment-gap))] flex-1"
              >
                {row.obs_date.slice(0, 7) !==
                  ticks[index - 1]?.obs_date.slice(0, 7) && (
                  <span className="block w-fit">
                    {formatMonth(row.obs_date)}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
        {control(1)}
      </div>
    </section>
  );
}

export function DateScrubber({ fieldId }: { fieldId: string | null }) {
  const data = useSeasonData(fieldId);
  const onSelect = useFieldStore((s) => s.setSelectedDate);
  return <DateScrubberView {...data} onSelect={onSelect} />;
}
