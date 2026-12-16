import { copy, formatShortDate } from "../../lib/copy";

import { Unavailable } from "./Unavailable";

const barWidth = 20;
const barGap = 2;
const weekWidth = 54;
const barRadius = 3;
const baseline = 110;
const baselineStroke = 1;
const rainStroke = 1.5;
const swatchRadius = 2;

type Week = { need: number; rain: number };
export function shortfall(weeks: readonly Week[]) {
  return weeks.reduce(
    (sum, week) => sum + Math.max(0, week.need - week.rain),
    0,
  );
}
export type WaterBalanceBarsProps = {
  weeks?: readonly (Week & { date: string })[];
  loading?: boolean;
};

export function WaterBalanceBarsView({
  weeks = [],
  loading,
}: WaterBalanceBarsProps) {
  const visible = weeks.slice(-8);
  const first = visible[0];
  const last = visible.at(-1);
  const max = Math.max(1, ...visible.flatMap((w) => [w.need, w.rain]));
  const height = (mm: number) => (mm * (baseline - rainStroke)) / max;
  return (
    <figure className="flex flex-col gap-inner" aria-busy={loading}>
      <h2 className="text-h2">{copy.waterTitle}</h2>
      {loading || !first || !last ? (
        <div className="grid aspect-[440/130] place-items-center text-label text-muted">
          <Unavailable />
        </div>
      ) : (
        <>
          <svg
            viewBox="0 0 440 130"
            className="w-full text-axis"
            role="img"
            aria-label={copy.waterTitle}
          >
            {visible.map((week, i) => {
              const x = 9 + i * weekWidth;
              return (
                <g key={week.date}>
                  <rect
                    x={x}
                    y={baseline - height(week.need)}
                    width={barWidth}
                    height={height(week.need)}
                    rx={barRadius}
                    className="fill-water"
                  />
                  <rect
                    x={x + barWidth + barGap}
                    y={baseline - height(week.rain)}
                    width={barWidth}
                    height={height(week.rain)}
                    rx={barRadius}
                    strokeWidth={rainStroke}
                    className="fill-none stroke-water"
                  />
                </g>
              );
            })}
            <line
              x1={0}
              x2={440}
              y1={baseline + 0.5}
              y2={baseline + 0.5}
              className="stroke-axis-line"
              strokeWidth={baselineStroke}
            />
            <text x={0} y={127} className="fill-muted">
              {formatShortDate(first.date)}
            </text>
            <text x={440} y={127} textAnchor="end" className="fill-muted">
              {formatShortDate(last.date)}
            </text>
          </svg>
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
            <span>
              {copy.shortfall(
                first.date,
                Number(shortfall(visible).toFixed(2)),
              )}
            </span>
          </figcaption>
        </>
      )}
    </figure>
  );
}

export function WaterBalanceBars(_props: { fieldId: string | null }) {
  return <WaterBalanceBarsView />;
}
