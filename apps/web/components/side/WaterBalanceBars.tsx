"use client";
import { useState } from "react";
import type { WaterBalance } from "../../lib/api";
import { copy, formatShortDate } from "../../lib/copy";
import { useWaterBalance } from "../../lib/queries";

import { Unavailable } from "./Unavailable";

const plotLeft = 44;

const plotTop = 28;
const weekWidth = 54;
const chartWidth = plotLeft + 8 * weekWidth;
const barWidth = 20;
const barGap = 2;
const barRadius = 3;
const baseline = 110;
const baselineStroke = 1;
const rainStroke = 1.5;
const swatchRadius = 2;

type Week = Pick<
  WaterBalance["weekly"][number],
  "start" | "crop_need_mm" | "rain_mm"
>;
export type WaterBalanceBarsProps = {
  water?: Pick<WaterBalance, "shortfall_since" | "total_shortfall_mm"> & {
    weekly: readonly Week[];
  };
  loading?: boolean;
};

function reading(mm: number | null) {
  return mm === null
    ? copy.unavailable
    : `${Number(mm.toFixed(1))} ${copy.millimeters}`;
}

export function WaterBalanceBarsView({
  water,
  loading,
}: WaterBalanceBarsProps) {
  const [hover, setHover] = useState<number | null>(null);
  const visible = water?.weekly.slice(-8) ?? [];
  const hovered = hover === null ? undefined : visible[hover];
  const first = visible[0];
  const last = visible.at(-1);
  const readings = visible
    .flatMap((w) => [w.crop_need_mm, w.rain_mm])
    .filter((mm) => mm !== null);
  const max = Math.max(1, ...readings);
  // Four intervals with whole millimeters for larger totals and tenths below 4.
  const precision = max < 4 ? 10 : 1;
  const intervals = 4;
  const step = Math.ceil((max * precision) / intervals);
  const ceiling = (intervals * step) / precision;
  const ticks = Array.from(
    { length: intervals + 1 },
    (_, i) => (i * step) / precision,
  );
  const height = (mm: number) => (mm * (baseline - plotTop)) / ceiling;
  return (
    <figure className="flex flex-col gap-inner" aria-busy={loading}>
      <h2 className="text-h2">{copy.waterTitle}</h2>
      {!water || !first || !last || !readings.length ? (
        <div className="grid aspect-[476/130] place-items-center text-label text-muted">
          <Unavailable />
        </div>
      ) : (
        <>
          <div className="relative">
            <svg
              viewBox={`0 0 ${chartWidth} 130`}
              onPointerMove={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                const x =
                  ((event.clientX - rect.left) / rect.width) * chartWidth -
                  plotLeft;
                setHover(x < 0 ? null : Math.floor(x / weekWidth));
              }}
              onPointerLeave={() => setHover(null)}
              onPointerCancel={() => setHover(null)}
              className="w-full text-axis"
              role="img"
              aria-label={copy.waterTitle}
            >
              <g className="fill-muted" textAnchor="end">
                <text x={plotLeft - 8} y={12}>
                  {copy.millimeters}
                </text>
                {ticks.map((tick) => (
                  <text
                    key={tick}
                    x={plotLeft - 8}
                    y={baseline - height(tick)}
                    dominantBaseline="middle"
                  >
                    {tick}
                  </text>
                ))}
              </g>
              {visible.map((week, i) => {
                const x =
                  plotLeft +
                  i * weekWidth +
                  (weekWidth - 2 * barWidth - barGap) / 2;
                return (
                  <g key={week.start}>
                    {week.crop_need_mm !== null && (
                      <rect
                        x={x}
                        y={baseline - height(week.crop_need_mm)}
                        width={barWidth}
                        height={height(week.crop_need_mm)}
                        rx={barRadius}
                        className="fill-water"
                      />
                    )}
                    {week.rain_mm !== null && (
                      <rect
                        x={x + barWidth + barGap}
                        y={baseline - height(week.rain_mm)}
                        width={barWidth}
                        height={height(week.rain_mm)}
                        rx={barRadius}
                        strokeWidth={rainStroke}
                        className="fill-none stroke-water"
                      />
                    )}
                  </g>
                );
              })}
              <line
                x1={plotLeft}
                x2={chartWidth}
                y1={baseline + 0.5}
                y2={baseline + 0.5}
                className="stroke-axis-line"
                strokeWidth={baselineStroke}
              />
              <text
                x={plotLeft + weekWidth / 2}
                y={127}
                textAnchor="middle"
                className="fill-muted"
              >
                {formatShortDate(first.start)}
              </text>
              {visible.length > 1 && (
                <text
                  x={Math.min(
                    plotLeft + (visible.length - 1) * weekWidth + weekWidth / 2,
                    chartWidth - weekWidth / 2,
                  )}
                  y={127}
                  textAnchor="middle"
                  className="fill-muted"
                >
                  {formatShortDate(last.start)}
                </text>
              )}
            </svg>
            {hovered && (
              <div
                role="tooltip"
                className={`pointer-events-none absolute top-0 rounded-tick border border-line bg-surface p-segment-gap text-caption text-ink ${(hover ?? 0) < 4 ? "right-0" : "left-0"}`}
              >
                <strong>{formatShortDate(hovered.start)}</strong>
                <div>
                  {copy.cropNeed}: {reading(hovered.crop_need_mm)}
                </div>
                <div>
                  {copy.rain}: {reading(hovered.rain_mm)}
                </div>
              </div>
            )}
          </div>
          <div className="sr-only">
            <table aria-label={copy.waterTitle}>
              <thead>
                <tr>
                  <th>{copy.date}</th>
                  <th>{copy.cropNeed}</th>
                  <th>{copy.rain}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((week) => (
                  <tr key={week.start}>
                    <th scope="row">{formatShortDate(week.start)}</th>
                    <td>{reading(week.crop_need_mm)}</td>
                    <td>{reading(week.rain_mm)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <figcaption className="flex flex-wrap gap-switcher text-caption text-muted">
            <span className="inline-flex items-center gap-[calc(var(--spacing-inner)/2)]">
              <svg width="12" height="12" aria-hidden="true">
                <rect
                  width="12"
                  height="12"
                  rx={swatchRadius}
                  className="fill-water"
                />
              </svg>
              {copy.cropNeed}
            </span>
            <span className="inline-flex items-center gap-[calc(var(--spacing-inner)/2)]">
              <svg width="12" height="12" aria-hidden="true">
                <rect
                  x={rainStroke / 2}
                  y={rainStroke / 2}
                  width={12 - rainStroke}
                  height={12 - rainStroke}
                  rx={swatchRadius}
                  className="fill-none stroke-water"
                  strokeWidth={rainStroke}
                />
              </svg>
              {copy.rain}
            </span>
            {water.total_shortfall_mm !== null && (
              <span>
                {copy.shortfall(
                  water.shortfall_since,
                  Number(water.total_shortfall_mm.toFixed(1)),
                )}
              </span>
            )}
          </figcaption>
        </>
      )}
    </figure>
  );
}

export function WaterBalanceBars({ fieldId }: { fieldId: string | null }) {
  const { data, isLoading } = useWaterBalance(fieldId);
  return <WaterBalanceBarsView water={data} loading={isLoading} />;
}
