import type { AgeingBucket } from './types';

const BAR_WIDTH = 48;
const SLOT = 100;
const PLOT_TOP = 16;
const PLOT_HEIGHT = 160;
const LABEL_Y = 196;
const GRID_LINES = 4;

// Whole-number tick step so a small count never gets a fractional axis.
const niceMax = (max: number) => Math.max(GRID_LINES, Math.ceil(max / GRID_LINES) * GRID_LINES);

export default function AgeingChart({ buckets }: { buckets: AgeingBucket[] }) {
  const top = niceMax(Math.max(...buckets.map((b) => b.count)));
  const width = buckets.length * SLOT + SLOT / 2;
  const y = (value: number) => PLOT_TOP + PLOT_HEIGHT - (value / top) * PLOT_HEIGHT;
  const description = buckets.map((b) => `${b.label} ${b.count}`).join(', ');

  return (
    <svg
      className="rep-svg"
      viewBox={`0 0 ${width} ${LABEL_Y + 8}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`Bar chart of open defects by age: ${description}`}
    >
      {Array.from({ length: GRID_LINES + 1 }, (_, i) => {
        const value = (top / GRID_LINES) * i;
        return (
          <g key={value}>
            <line className="rep-grid-line" x1={SLOT / 2} x2={width} y1={y(value)} y2={y(value)} />
            <text className="rep-axis" x={SLOT / 2 - 8} y={y(value)} textAnchor="end" dy="0.3em">
              {value}
            </text>
          </g>
        );
      })}
      {buckets.map((b, i) => {
        const x = SLOT / 2 + i * SLOT + (SLOT - BAR_WIDTH) / 2;
        return (
          <g key={b.key}>
            <rect
              className="rep-bar-fill"
              x={x}
              y={y(b.count)}
              width={BAR_WIDTH}
              height={PLOT_TOP + PLOT_HEIGHT - y(b.count)}
            />
            <text className="rep-axis" x={x + BAR_WIDTH / 2} y={LABEL_Y} textAnchor="middle">
              {b.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
