"use client";

import { useState } from "react";
import { formatBucket, formatCount, niceTicks } from "../format";
import type { Bucket, SeriesPoint } from "../types";
import { useWidth } from "./useWidth";

const HEIGHT = 240;
const M = { top: 12, right: 16, bottom: 28, left: 44 };

const SERIES = [
  { key: "views", label: "Page views", color: "var(--series-1)" },
  { key: "visitors", label: "Unique visitors", color: "var(--series-2)" }
] as const;

/** Page views and unique visitors over time: two lines on one count axis. */
export function TrafficChart({ data, bucket }: { data: SeriesPoint[]; bucket: Bucket }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  const innerW = width - M.left - M.right;
  const innerH = HEIGHT - M.top - M.bottom;
  const max = Math.max(1, ...data.map((d) => d.views));
  const ticks = niceTicks(max);
  const yMax = ticks[ticks.length - 1] || 1;

  const x = (i: number) => M.left + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const y = (v: number) => M.top + innerH - (v / yMax) * innerH;

  const path = (key: "views" | "visitors") =>
    data.map((d, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(d[key]).toFixed(1)}`).join(" ");

  // About six x labels, evenly spread.
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(innerW / 90))));

  function indexFromPointer(e: React.PointerEvent<SVGRectElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    if (data.length <= 1) return 0;
    return Math.min(data.length - 1, Math.max(0, Math.round((px / rect.width) * (data.length - 1))));
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!data.length) return;
    if (e.key === "ArrowRight") setActive((i) => Math.min(data.length - 1, (i ?? -1) + 1));
    else if (e.key === "ArrowLeft") setActive((i) => Math.max(0, (i ?? data.length) - 1));
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  }

  const point = active !== null ? data[active] : null;
  const tooltipLeft = active !== null ? Math.min(Math.max(x(active), 90), width - 90) : 0;

  return (
    <figure className="chart">
      <div className="chart__head">
        <ul className="legend" aria-label="Legend">
          {SERIES.map((s) => (
            <li key={s.key}>
              <span className="legend__line" style={{ background: s.color }} aria-hidden="true" />
              {s.label}
            </li>
          ))}
        </ul>
        <button type="button" className="link-button small" onClick={() => setShowTable((v) => !v)}>
          {showTable ? "Show chart" : "Show table"}
        </button>
      </div>

      {showTable ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{bucket === "hour" ? "Hour" : "Day"}</th>
                <th scope="col" className="num">
                  Page views
                </th>
                <th scope="col" className="num">
                  Unique visitors
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.t}>
                  <td>{formatBucket(d.t, bucket, true)}</td>
                  <td className="num">{d.views.toLocaleString("en")}</td>
                  <td className="num">{d.visitors.toLocaleString("en")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={ref} className="chart__plot">
          <svg width={width} height={HEIGHT} role="img" aria-label="Page views and unique visitors over time">
            {ticks.map((t) => (
              <g key={t}>
                <line className="chart__grid" x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} />
                <text className="chart__tick" x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end">
                  {formatCount(t)}
                </text>
              </g>
            ))}
            {data.map((d, i) =>
              i % labelEvery === 0 ? (
                <text key={d.t} className="chart__tick" x={x(i)} y={HEIGHT - 8} textAnchor="middle">
                  {formatBucket(d.t, bucket)}
                </text>
              ) : null
            )}

            {SERIES.map((s) => (
              <path
                key={s.key}
                d={path(s.key)}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}

            {active !== null && point && (
              <g>
                <line className="chart__crosshair" x1={x(active)} x2={x(active)} y1={M.top} y2={M.top + innerH} />
                {SERIES.map((s) => (
                  <circle
                    key={s.key}
                    cx={x(active)}
                    cy={y(point[s.key])}
                    r={4}
                    fill={s.color}
                    stroke="var(--surface)"
                    strokeWidth={2}
                  />
                ))}
              </g>
            )}

            {/* Hit area: the whole plot, so the pointer only has to find the date. */}
            <rect
              x={M.left}
              y={M.top}
              width={innerW}
              height={innerH}
              fill="transparent"
              tabIndex={0}
              aria-label="Traffic chart. Use the left and right arrow keys to read values."
              onPointerMove={(e) => setActive(indexFromPointer(e))}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive((i) => i ?? data.length - 1)}
              onBlur={() => setActive(null)}
              onKeyDown={onKeyDown}
            />
          </svg>

          {point && (
            <div className="tooltip" style={{ left: tooltipLeft }} role="status">
              <p className="tooltip__title">{formatBucket(point.t, bucket, true)}</p>
              {SERIES.map((s) => (
                <p key={s.key} className="tooltip__row">
                  <span className="legend__line" style={{ background: s.color }} aria-hidden="true" />
                  <strong>{point[s.key].toLocaleString("en")}</strong>
                  <span className="muted">{s.label}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </figure>
  );
}
