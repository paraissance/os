import { formatDay, percentChange } from "@/lib/os-analytics";
import { smoothPath } from "@/lib/smooth-path";
import { cx } from "@/components/ui/primitives";

/** "↑ 40%" / "↓ 20%" / "new" against the previous period, as a small pill. */
export function Delta({ current, previous, days = 30, className }: { current: number; previous: number; days?: number; className?: string }) {
  const change = percentChange(current, previous);
  const text = change === null ? "new" : change === 0 ? "same" : `${change > 0 ? "↑" : "↓"} ${Math.abs(change)}%`;
  const label =
    change === null ? "new this period" : change === 0 ? "no change" : `${change > 0 ? "up" : "down"} ${Math.abs(change)} percent`;
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold tabular-nums",
        change !== null && change < 0 ? "bg-ink text-paper" : "bg-mist text-ink",
        className,
      )}
    >
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">{label} versus the previous {days} days</span>
    </span>
  );
}

/** The period's shape as a soft line over a faint fill; it stretches to the box it is given. The number carries the meaning, so screen readers skip this. */
export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const max = Math.max(1, ...values);
  const line = smoothPath(values.map((v, i) => [values.length > 1 ? (i / (values.length - 1)) * 100 : 50, 31 - (v / max) * 26]));
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true" className={cx("block", className)}>
      <path d={`${line} L100,32 L0,32 Z`} fill="currentColor" fillOpacity="0.08" />
      <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Daily bars that grow up one after another. The summary in aria-label carries the numbers for screen readers. */
export function BarChart({ points, unit, height = 120 }: { points: { date: string; value: number }[]; unit: string; height?: number }) {
  if (!points.length) return null;
  const max = Math.max(1, ...points.map((p) => p.value));
  const total = points.reduce((s, p) => s + p.value, 0);
  const peak = points.reduce((a, b) => (b.value > a.value ? b : a), points[0]);
  const gap = 3;
  const barW = 9;
  const width = points.length * (barW + gap) - gap;
  return (
    <figure className="rounded-2xl bg-wash p-5">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="block h-36 w-full"
        role="img"
        aria-label={`${total} ${unit} over ${points.length} days. Busiest day ${formatDay(peak.date)} with ${peak.value}.`}
      >
        {points.map((p, i) => {
          const h = p.value === 0 ? 2 : Math.max(4, (p.value / max) * height);
          return (
            <rect
              key={p.date}
              x={i * (barW + gap)}
              y={height - h}
              width={barW}
              height={h}
              rx={2}
              fill="currentColor"
              opacity={p.value === 0 ? 0.15 : 1}
              className="animate-grow-y [transform-box:fill-box] [transform-origin:bottom]"
              style={{ animationDelay: `${i * 18}ms` }}
            >
              <title>{`${formatDay(p.date)}: ${p.value} ${unit}`}</title>
            </rect>
          );
        })}
      </svg>
      <figcaption className="mt-3 flex justify-between text-xs text-muted">
        <span>{formatDay(points[0].date)}</span>
        <span className="font-semibold text-ink">Best day: {peak.value}</span>
        <span>{formatDay(points[points.length - 1].date)}</span>
      </figcaption>
    </figure>
  );
}
