"use client";

import { scaleLinear } from "d3-scale";
import { area, line } from "d3-shape";
import { useMemo, useState } from "react";
import { copy, formatMonth, formatShortDate } from "../../lib/copy";
import { type Metric, useFieldStore } from "../../lib/store";
import { SegmentedControl } from "../ui/SegmentedControl";
import {
  type ObservationProps,
  ObservationState,
  useSeasonData,
} from "./ObservationState";
import {
  type Bounds,
  currentSeason,
  type Point,
  seasonDay,
  seasonSeries,
} from "./season";

const lineStroke = 2;
const dotStroke = 1.5;
const ruleStroke = 1.5;
const dotRadius = 3;
const selectedRadius = 5.5;
const swatchRadius = 2;
const chartWidth = 440;
const plotLeft = 44;
const plotTop = 24;
const axes = {
  ndvi: { name: copy.axisName.ndvi, ticks: [0, 0.25, 0.5, 0.75, 1] },
  ndmi: { name: copy.axisName.ndmi, ticks: [-0.4, -0.15, 0.1, 0.35, 0.6] },
};
const chartBottom = 170;
const padding = selectedRadius + dotStroke / 2;
const x = scaleLinear()
  .domain([0, 365])
  .range([plotLeft + padding, chartWidth - padding]);
const months = Array.from({ length: 12 }, (_, offset) =>
  new Date(Date.UTC(1999, 6 + offset, 1)).toISOString().slice(0, 10),
);

function formatRange(range: Bounds) {
  return [range.low.toFixed(2), range.high.toFixed(2)].join(" – ");
}

export type SeasonChartProps = ObservationProps & {
  metric: Metric;
  onMetric: (metric: Metric) => void;
};

export function SeasonChartView({
  observations,
  selectedDate,
  metric,
  onMetric,
  season = currentSeason(),
  state,
  onRetry,
}: SeasonChartProps) {
  const { points, band } = useMemo(
    () => seasonSeries(observations, metric, season),
    [observations, metric, season],
  );
  const [hoverDate, setHoverDate] = useState<string | null>(null);
  const hovered = points.find((p) => p.date === hoverDate);
  const axis = axes[metric];
  const floor = Math.min(...axis.ticks);
  const ceiling = Math.max(...axis.ticks);
  const y = scaleLinear()
    .domain([floor, ceiling])
    .range([chartBottom - padding, plotTop + padding])
    .clamp(true);
  const path = line<Point>()
    .x((p) => x(p.day))
    .y((p) => y(p.value))(points);
  // Preserve gaps where fewer than two seasons have readings.
  const days = new Map(band.map((b) => [b.day, b]));
  const rangeAtHover = hovered && days.get(hovered.day);
  const bandPath = area<Bounds | undefined>()
    .defined((b) => b !== undefined)
    .x((b) => x(b?.day ?? 0))
    .y0((b) => y(b?.low ?? 0))
    .y1((b) => y(b?.high ?? 0))(
    Array.from({ length: 366 }, (_, day) => days.get(day)),
  );
  const selected = points.find((p) => p.date === selectedDate);
  // Dense observations can overlap. Paint the selected dot last.
  const dots = selected
    ? [...points.filter((p) => p !== selected), selected]
    : points;
  return (
    <figure className="flex flex-col gap-inner">
      <div className="flex flex-wrap items-center justify-between gap-inner">
        <h2 className="text-h2">{copy.seasonTitle}</h2>
        <SegmentedControl
          label={copy.metric}
          options={Object.values(copy.metrics)}
          value={copy.metrics[metric]}
          onChange={(label) =>
            onMetric(label === copy.metrics.ndvi ? "ndvi" : "ndmi")
          }
        />
      </div>
      {!points.length || (state && state !== "ready") ? (
        <ObservationState state={state} onRetry={onRetry} />
      ) : (
        <>
          <div className="relative">
            <svg
              viewBox={`0 0 ${chartWidth} 190`}
              onPointerMove={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                const day = x.invert(
                  ((event.clientX - rect.left) / rect.width) * chartWidth,
                );
                const nearest = points.reduce((a, b) =>
                  Math.abs(a.day - day) <= Math.abs(b.day - day) ? a : b,
                );
                setHoverDate(nearest.date);
              }}
              onPointerLeave={() => setHoverDate(null)}
              onPointerCancel={() => setHoverDate(null)}
              className="w-full text-axis"
              role="img"
              aria-label={copy.seasonLabel(metric)}
            >
              <g className="fill-muted" textAnchor="end">
                <text x={plotLeft - padding} y={12}>
                  {axis.name}
                </text>
                {axis.ticks.map((tick) => (
                  <text
                    key={tick}
                    x={plotLeft - padding}
                    y={y(tick)}
                    dominantBaseline="middle"
                  >
                    {tick}
                  </text>
                ))}
              </g>
              {bandPath && <path d={bandPath} className="fill-band" />}
              {path && (
                <path
                  d={path}
                  className="fill-none stroke-ink"
                  strokeWidth={lineStroke}
                  strokeLinejoin="round"
                />
              )}
              {selected && (
                <line
                  x1={x(selected.day)}
                  x2={x(selected.day)}
                  y1={plotTop}
                  y2={chartBottom}
                  className="stroke-season-selection"
                  strokeWidth={ruleStroke}
                />
              )}
              {hovered && (
                <g className="stroke-muted" strokeDasharray={dotRadius}>
                  <line
                    x1={x(hovered.day)}
                    x2={x(hovered.day)}
                    y1={plotTop}
                    y2={chartBottom}
                  />
                  <line
                    x1={plotLeft}
                    x2={chartWidth}
                    y1={y(hovered.value)}
                    y2={y(hovered.value)}
                  />
                </g>
              )}
              {dots.map((p) => {
                const r = p === selected ? selectedRadius : dotRadius;
                const mark = {
                  className:
                    p === selected
                      ? "fill-season-selection stroke-ground"
                      : "fill-ground stroke-ink",
                  strokeWidth: dotStroke,
                };
                if (p.value < floor || p.value > ceiling) {
                  const tip = p.value < floor ? r : -r;
                  return (
                    <polygon
                      key={p.date}
                      transform={`translate(${x(p.day)} ${y(p.value)})`}
                      points={`${-r},${-tip} ${r},${-tip} 0,${tip}`}
                      strokeLinejoin="round"
                      {...mark}
                    />
                  );
                }
                return (
                  <circle
                    key={p.date}
                    cx={x(p.day)}
                    cy={y(p.value)}
                    r={r}
                    {...mark}
                  />
                );
              })}
              {months.map((date) => (
                <text
                  key={date}
                  x={x(seasonDay(date))}
                  y={186}
                  className="fill-muted"
                >
                  {formatMonth(date)}
                </text>
              ))}
            </svg>
            {hovered && (
              <div
                role="tooltip"
                className={`pointer-events-none absolute top-0 rounded-tick border border-line bg-surface p-segment-gap text-caption text-ink ${x(hovered.day) < chartWidth / 2 ? "right-0" : "left-0"}`}
              >
                <strong>{formatShortDate(hovered.date)}</strong>{" "}
                {hovered.value.toFixed(2)}
                {rangeAtHover && (
                  <div className="flex items-center gap-segment-gap text-muted">
                    <span className="h-segment-gap w-inner bg-band" />
                    {formatRange(rangeAtHover)}
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="sr-only">
            <table aria-label={copy.seasonLabel(metric)}>
              <thead>
                <tr>
                  <th>{copy.date}</th>
                  <th>{copy.metrics[metric]}</th>
                  {bandPath && <th>{copy.usualRange}</th>}
                </tr>
              </thead>
              <tbody>
                {points.map((p) => {
                  const range = days.get(p.day);
                  return (
                    <tr key={p.date}>
                      <th scope="row">{formatShortDate(p.date)}</th>
                      <td>{p.value.toFixed(2)}</td>
                      {bandPath && <td>{range && formatRange(range)}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <figcaption className="flex flex-wrap gap-switcher text-caption text-muted">
            <span className="inline-flex items-center gap-[calc(var(--spacing-inner)/2)]">
              <svg width="18" height="10" aria-hidden="true">
                <line
                  x1="0"
                  x2="18"
                  y1="5"
                  y2="5"
                  className="stroke-ink"
                  strokeWidth={lineStroke}
                />
              </svg>
              {copy.thisSeason}
            </span>
            {bandPath && (
              <span className="inline-flex items-center gap-[calc(var(--spacing-inner)/2)]">
                <svg width="18" height="10" aria-hidden="true">
                  <rect
                    width="18"
                    height="10"
                    rx={swatchRadius}
                    className="fill-band"
                  />
                </svg>
                {copy.usualRange}
              </span>
            )}
          </figcaption>
        </>
      )}
    </figure>
  );
}

export function SeasonChart({ fieldId }: { fieldId: string | null }) {
  const data = useSeasonData(fieldId);
  const metric = useFieldStore((s) => s.metric);
  const onMetric = useFieldStore((s) => s.setMetric);
  return <SeasonChartView {...data} metric={metric} onMetric={onMetric} />;
}
