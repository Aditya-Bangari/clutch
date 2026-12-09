"use client";

import { useId, useState } from "react";

const W = 640;
const H = 200;
const PAD = { l: 40, r: 12, t: 12, b: 24 };
const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

/**
 * One series (Clutch rating over the last year): 2px line, soft area,
 * recessive grid, crosshair + tooltip on hover. No legend (single series).
 */
export function RatingChart({ history }: { history: [number, number][] }) {
  const [hover, setHover] = useState<number | null>(null);
  const gradId = useId();
  if (history.length < 2) return <p className="text-sm text-muted">Not enough rated series yet.</p>;

  const ys = history.map((h) => h[1]);
  const lo = Math.floor((Math.min(...ys) - 20) / 50) * 50;
  const hi = Math.ceil((Math.max(...ys) + 20) / 50) * 50;
  const x0 = history[0]![0];
  const x1 = history.at(-1)![0];
  const x = (d: number) => PAD.l + ((d - x0) / Math.max(1, x1 - x0)) * (W - PAD.l - PAD.r);
  const y = (r: number) => PAD.t + (1 - (r - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  const line = history.map(([d, r], i) => `${i ? "L" : "M"}${x(d).toFixed(1)},${y(r).toFixed(1)}`).join("");
  const area = `${line}L${x(x1)},${H - PAD.b}L${x(x0)},${H - PAD.b}Z`;
  const step = (hi - lo) / 50 > 6 ? 100 : 50;
  const ticks = Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  // Month labels: first point of every other month
  const months = history.filter((h, i) => i === 0 || new Date(h[0] * 864e5).getUTCMonth() !== new Date(history[i - 1]![0] * 864e5).getUTCMonth()).filter((_, i) => i % 2 === 0);

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    for (let i = 1; i < history.length; i++) if (Math.abs(x(history[i]![0]) - px) < Math.abs(x(history[best]![0]) - px)) best = i;
    setHover(best);
  };
  const h = hover !== null ? history[hover]! : null;
  const change = ys.at(-1)! - ys[0]!;

  return (
    <figure>
      <figcaption className="sr-only">
        Clutch rating over the last year: from {ys[0]} to {ys.at(-1)} ({change >= 0 ? "+" : ""}
        {change}).
      </figcaption>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full touch-none select-none"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          role="img"
          aria-label="Rating history chart"
        >
          <defs>
            <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeOpacity="0.6" strokeDasharray="2 4" />
              <text x={PAD.l - 6} y={y(t) + 3} textAnchor="end" className="fill-muted font-mono text-[9px]">
                {t}
              </text>
            </g>
          ))}
          {months.map(([d]) => (
            <text key={d} x={x(d)} y={H - 6} textAnchor="middle" className="fill-muted font-mono text-[9px]">
              {month.format(new Date(d * 864e5))}
            </text>
          ))}
          <path d={area} fill={`url(#${gradId})`} />
          <path d={line} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={x(x1)} cy={y(ys.at(-1)!)} r="4" fill="var(--primary)" stroke="var(--surface)" strokeWidth="2" />
          {h && (
            <g>
              <line x1={x(h[0])} x2={x(h[0])} y1={PAD.t} y2={H - PAD.b} stroke="var(--muted)" strokeOpacity="0.6" />
              <circle cx={x(h[0])} cy={y(h[1])} r="4.5" fill="var(--primary)" stroke="var(--surface)" strokeWidth="2" />
            </g>
          )}
        </svg>
        {h && (
          <div
            className="pointer-events-none absolute top-1 rounded-game border border-line bg-bg/95 px-2 py-1 text-xs shadow-lg"
            style={{ left: `${(x(h[0]) / W) * 100}%`, transform: `translateX(${x(h[0]) > W * 0.7 ? "-105%" : "8px"})` }}
          >
            <span className="block font-mono text-[10px] text-muted">{date.format(new Date(h[0] * 864e5))}</span>
            <span className="font-stat text-sm font-bold tabular-nums">{h[1]}</span>
          </div>
        )}
      </div>
    </figure>
  );
}
