"use client";

import { useRef, useState } from "react";

// Single-series line (no legend: the title names it), a solid hairline reference for the
// baseline, crosshair + tooltip on hover and arrow keys, and a table view.
// Color: dataviz reference palette slot 1 (validated: lightness, chroma, contrast).

export interface TrendPoint {
  week: string; // YYYY-MM-DD, Monday
  medianHours: number;
  decided: number;
}

const W = 1040;
const H = 300;
const PAD = { top: 16, right: 120, bottom: 28, left: 40 };
const fmtWeek = (w: string) =>
  new Date(`${w}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const days = (h: number) => (h / 24).toFixed(1);

export function TrendChart({
  points,
  baselineHours,
  baselineLabel,
}: {
  points: TrendPoint[];
  baselineHours: number;
  baselineLabel: string;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<number | null>(null);
  if (points.length < 2) return null;

  const maxDays = Math.ceil(Math.max(baselineHours, ...points.map((p) => p.medianHours)) / 24);
  const ticks = Array.from({ length: maxDays + 1 }, (_, i) => i);
  const x = (i: number) => PAD.left + (i * (W - PAD.left - PAD.right)) / (points.length - 1);
  const y = (h: number) => PAD.top + (1 - h / 24 / maxDays) * (H - PAD.top - PAD.bottom);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.medianHours)}`).join(" ");
  const last = points.length - 1;

  function nearest(clientX: number) {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box) return;
    const vx = ((clientX - box.left) / box.width) * W;
    let best = 0;
    points.forEach((_, i) => {
      if (Math.abs(x(i) - vx) < Math.abs(x(best) - vx)) best = i;
    });
    setActive(best);
  }

  const a = active === null ? null : points[active];

  return (
    <div className="viz-root flex flex-col gap-3">
      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full touch-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--series-1)]/40"
          role="img"
          aria-label={`Median time to decision by week, from ${days(points[0].medianHours)} to ${days(points[last].medianHours)} days, against a baseline of ${days(baselineHours)} days. Use arrow keys to read each week.`}
          tabIndex={0}
          onPointerMove={(e) => nearest(e.clientX)}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((v) => v ?? last)}
          onBlur={() => setActive(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") setActive((v) => Math.max(0, (v ?? last) - 1));
            if (e.key === "ArrowRight") setActive((v) => Math.min(last, (v ?? 0) + 1));
          }}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={y(t * 24)}
                y2={y(t * 24)}
                stroke="var(--grid)"
                strokeWidth={1}
              />
              <text
                x={PAD.left - 8}
                y={y(t * 24)}
                dy="0.32em"
                textAnchor="end"
                fontSize={11}
                fill="var(--text-secondary)"
              >
                {t}d
              </text>
            </g>
          ))}
          {points.map((p, i) => (
            <text
              key={p.week}
              x={x(i)}
              y={H - 8}
              textAnchor="middle"
              fontSize={11}
              fill="var(--text-secondary)"
            >
              {fmtWeek(p.week)}
            </text>
          ))}

          {/* Baseline reference: solid hairline, labeled at the right */}
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={y(baselineHours)}
            y2={y(baselineHours)}
            stroke="var(--reference)"
            strokeWidth={1.5}
          />
          <text x={W - PAD.right + 8} y={y(baselineHours)} fontSize={11} fill="var(--text-secondary)">
            <tspan x={W - PAD.right + 8} dy="-0.2em">
              {baselineLabel}
            </tspan>
            <tspan x={W - PAD.right + 8} dy="1.3em">
              {days(baselineHours)} days
            </tspan>
          </text>

          <path
            d={`${path} L${x(last)},${y(0)} L${x(0)},${y(0)} Z`}
            fill="var(--series-1)"
            opacity={0.1}
          />
          <path
            d={path}
            fill="none"
            stroke="var(--series-1)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <circle
            cx={x(last)}
            cy={y(points[last].medianHours)}
            r={4}
            fill="var(--series-1)"
            stroke="var(--surface-1)"
            strokeWidth={2}
          />
          <text
            x={x(last) + 8}
            y={y(points[last].medianHours)}
            dy="0.32em"
            fontSize={12}
            fontWeight={600}
            fill="var(--text-primary)"
          >
            {days(points[last].medianHours)} days
          </text>

          {active !== null && (
            <g pointerEvents="none">
              <line
                x1={x(active)}
                x2={x(active)}
                y1={PAD.top}
                y2={H - PAD.bottom}
                stroke="var(--text-secondary)"
                strokeWidth={1}
              />
              <circle
                cx={x(active)}
                cy={y(points[active].medianHours)}
                r={5}
                fill="var(--series-1)"
                stroke="var(--surface-1)"
                strokeWidth={2}
              />
            </g>
          )}
        </svg>

        {a && active !== null && (
          <div
            role="status"
            className="bg-background pointer-events-none absolute top-2 rounded-lg border px-3 py-2 text-xs shadow-sm"
            style={{
              left: `${(x(active) / W) * 100}%`,
              transform: active > last / 2 ? "translateX(calc(-100% - 12px))" : "translateX(12px)",
            }}
          >
            <div className="text-muted-foreground">Week of {fmtWeek(a.week)}</div>
            <div className="mt-1 flex items-center gap-2">
              <span className="inline-block h-0.5 w-3 rounded bg-[var(--series-1)]" />
              <span className="text-foreground font-semibold">{days(a.medianHours)} days</span>
              <span className="text-muted-foreground">median</span>
            </div>
            <div className="text-muted-foreground">{a.decided} ads decided</div>
          </div>
        )}
      </div>

      <details className="text-sm">
        <summary className="text-muted-foreground cursor-pointer text-xs">Show as a table</summary>
        <table className="mt-2 w-full max-w-md text-left text-xs">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 font-normal">Week of</th>
              <th className="py-1 font-normal">Median time to decision</th>
              <th className="py-1 font-normal">Ads decided</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.week} className="border-t">
                <td className="py-1">{fmtWeek(p.week)}</td>
                <td className="py-1">{days(p.medianHours)} days</td>
                <td className="py-1">{p.decided}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
