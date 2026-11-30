"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cx } from "@/components/ui/primitives";

/*
 * Visitors per day across every business: the period as a solid line over a
 * soft fill, the period before as a dashed line. Hover (or the arrow keys)
 * reads a day; otherwise the busiest day is marked.
 */

/** The drawing's own units. It stretches to the card's width; lines keep their width. Height is 1:1 with CSS pixels. */
const W = 600;
const H = 160;
const HEADROOM = 0.2;

const at = (date: string) => Date.parse(`${date}T00:00:00Z`);
const LONG = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const INITIAL = new Intl.DateTimeFormat("en-GB", { weekday: "narrow", timeZone: "UTC" });
const DAY_OF_MONTH = new Intl.DateTimeFormat("en-GB", { day: "numeric", timeZone: "UTC" });

/** A smooth line through the points that never overshoots them (monotone cubic), as an SVG path. */
function smoothPath(points: [number, number][]): string {
  const n = points.length;
  if (n < 2) return n ? `M${points[0][0]},${points[0][1]}` : "";
  const slope = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangent = points.map((_, i) => (i === 0 ? slope[0] : i === n - 1 ? slope[n - 2] : slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      tangent[i] = tangent[i + 1] = 0;
      continue;
    }
    const a = tangent[i] / slope[i];
    const b = tangent[i + 1] / slope[i];
    const s = a * a + b * b;
    if (s > 9) {
      tangent[i] = (3 / Math.sqrt(s)) * a * slope[i];
      tangent[i + 1] = (3 / Math.sqrt(s)) * b * slope[i];
    }
  }
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const third = (x1 - x0) / 3;
    d += ` C${x0 + third},${y0 + tangent[i] * third} ${x1 - third},${y1 - tangent[i + 1] * third} ${x1},${y1}`;
  }
  return d;
}

/** Keeps a label inside the card near either edge. */
function anchor(percent: number) {
  return percent < 14 ? "translate-x-0" : percent > 86 ? "-translate-x-full" : "-translate-x-1/2";
}

export function VisitorsChart({ days, before, span }: { days: { date: string; visitors: number }[]; before: number[]; span: number }) {
  const gradient = useId();
  const [active, setActive] = useState<number | null>(null);
  const n = days.length;
  if (!n) return null;

  const max = Math.max(1, ...days.map((d) => d.visitors), ...before);
  const x = (i: number) => (n === 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v: number) => H - (v / max) * H * (1 - HEADROOM);
  const now = days.map((d, i) => [x(i), y(d.visitors)] as [number, number]);
  const then = before.map((v, i) => [x(i), y(v)] as [number, number]);
  const line = smoothPath(now);
  const empty = days.every((d) => !d.visitors) && before.every((v) => !v);

  const peak = days.reduce((best, d, i) => (d.visitors > days[best].visitors ? i : best), 0);
  const shown = active ?? (days[peak].visitors ? peak : null);
  const left = (i: number) => (x(i) / W) * 100;
  const earlier = (i: number) => LONG.format(at(days[i].date) - span * 86_400_000);

  function pick(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    setActive(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
  }
  function step(e: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, Home: -n, End: n };
    if (!(e.key in moves)) return;
    e.preventDefault();
    setActive((a) => Math.max(0, Math.min(n - 1, (a ?? n - 1) + moves[e.key])));
  }

  const labelled = days.map((_, i) => (n <= 7 ? true : (n - 1 - i) % 5 === 0));

  return (
    <figure className="mt-5">
      <figcaption className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="h-0.5 w-5 rounded-full bg-ink" />
          Last {span} days
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="w-5 border-t-2 border-dashed border-subtle" />
          {span} days before
        </span>
      </figcaption>

      <div className="px-3">
        <div
          tabIndex={0}
          aria-label={`Visitors per day over the last ${span} days. Arrow keys read each day.`}
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((a) => a ?? n - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={step}
          className="relative h-40 cursor-crosshair touch-pan-y rounded-sm focus-visible:outline-offset-8"
        >
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full origin-bottom animate-grow-y overflow-visible text-ink">
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.16" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0, 1, 2, 3].map((k) => {
              const gy = H * HEADROOM + (k * H * (1 - HEADROOM)) / 3;
              return <line key={k} x1="0" x2={W} y1={gy} y2={gy} stroke="currentColor" strokeOpacity="0.1" strokeDasharray="2 6" vectorEffect="non-scaling-stroke" />;
            })}
            <path d={smoothPath(then)} fill="none" className="text-subtle" stroke="currentColor" strokeWidth="1.75" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
            <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#${gradient})`} />
            <path d={line} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>

          {empty ? <p className="absolute inset-x-0 top-1/3 text-center text-sm font-semibold text-muted">No visits counted yet</p> : null}

          {shown !== null ? (
            <div aria-hidden="true" className="pointer-events-none absolute inset-y-0" style={{ left: `${left(shown)}%` }}>
              <span className="absolute inset-y-0 -translate-x-1/2 border-l border-dashed border-ink/25" />
              {active !== null ? (
                <span className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-subtle bg-paper" style={{ top: then[shown][1] }} />
              ) : null}
              <span className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-[3px] ring-paper" style={{ top: now[shown][1] }} />
              <span
                className={cx(
                  "absolute -translate-y-full whitespace-nowrap rounded-xl bg-ink text-paper shadow-[0_12px_24px_-12px_var(--color-shade)]",
                  anchor(left(shown)),
                  active === null ? "px-2.5 py-1 text-xs font-bold tabular-nums" : "px-3 py-2 text-xs",
                )}
                style={{ top: Math.min(now[shown][1], then[shown][1]) - 12 }}
              >
                {active === null ? (
                  days[shown].visitors.toLocaleString("en-US")
                ) : (
                  <>
                    <span className="block font-bold">{LONG.format(at(days[shown].date))}</span>
                    <span className="block tabular-nums">{days[shown].visitors.toLocaleString("en-US")} visitors</span>
                    <span className="block tabular-nums text-paper/70">
                      {before[shown].toLocaleString("en-US")} on {earlier(shown)}
                    </span>
                  </>
                )}
              </span>
            </div>
          ) : null}
        </div>

        <div aria-hidden="true" className="relative mt-3 h-7 text-xs font-semibold text-muted">
          {days.map((d, i) =>
            labelled[i] ? (
              <span
                key={d.date}
                className={cx(
                  "absolute top-0 flex size-7 -translate-x-1/2 items-center justify-center rounded-full",
                  i === n - 1 && "bg-ink text-paper",
                  i === active && i !== n - 1 && "bg-mist text-ink",
                )}
                style={{ left: `${left(i)}%` }}
              >
                {n <= 7 ? INITIAL.format(at(d.date)) : DAY_OF_MONTH.format(at(d.date))}
              </span>
            ) : null,
          )}
        </div>
      </div>

      <p aria-live="polite" className="sr-only">
        {active !== null ? `${LONG.format(at(days[active].date))}: ${days[active].visitors} visitors; ${before[active]} on ${earlier(active)}.` : ""}
      </p>
      <table className="sr-only">
        <caption>Visitors per day</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Visitors</th>
            <th scope="col">{span} days earlier</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d, i) => (
            <tr key={d.date}>
              <th scope="row">{LONG.format(at(d.date))}</th>
              <td>{d.visitors}</td>
              <td>{before[i] ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
