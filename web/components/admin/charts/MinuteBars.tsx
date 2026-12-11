"use client";

import { useState } from "react";
import { formatTime, niceTicks } from "../format";
import { useWidth } from "./useWidth";

const HEIGHT = 140;
const M = { top: 8, right: 8, bottom: 22, left: 28 };

/** Column with a 4px rounded top and a square base. */
function columnPath(x: number, y: number, w: number, h: number) {
  if (h <= 0) return "";
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

/** Page views per minute over the last 30 minutes (one series). */
export function MinuteBars({ data }: { data: { t: string; views: number }[] }) {
  const [ref, width] = useWidth<HTMLDivElement>(480);
  const [active, setActive] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  const innerW = width - M.left - M.right;
  const innerH = HEIGHT - M.top - M.bottom;
  const ticks = niceTicks(Math.max(1, ...data.map((d) => d.views)), 2);
  const yMax = ticks[ticks.length - 1] || 1;
  const band = innerW / Math.max(1, data.length);
  const barW = Math.max(2, Math.min(24, band - 2));

  const point = active !== null ? data[active] : null;

  return (
    <figure className="chart">
      <div className="chart__head">
        <figcaption className="small muted">Page views per minute, last 30 minutes</figcaption>
        <button type="button" className="link-button small" onClick={() => setShowTable((v) => !v)}>
          {showTable ? "Show chart" : "Show table"}
        </button>
      </div>

      {showTable ? (
        <div className="table-wrap table-wrap--short">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Minute</th>
                <th scope="col" className="num">
                  Page views
                </th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.t}>
                  <td>{formatTime(d.t)}</td>
                  <td className="num">{d.views}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={ref} className="chart__plot">
          <svg width={width} height={HEIGHT} role="img" aria-label="Page views per minute, last 30 minutes">
            {ticks.map((t) => {
              const ty = M.top + innerH - (t / yMax) * innerH;
              return (
                <g key={t}>
                  <line className="chart__grid" x1={M.left} x2={width - M.right} y1={ty} y2={ty} />
                  <text className="chart__tick" x={M.left - 6} y={ty} dy="0.32em" textAnchor="end">
                    {t}
                  </text>
                </g>
              );
            })}
            {data.map((d, i) => {
              const h = (d.views / yMax) * innerH;
              const bx = M.left + i * band + (band - barW) / 2;
              return (
                <g key={d.t}>
                  <path
                    d={columnPath(bx, M.top + innerH - h, barW, h)}
                    fill="var(--series-1)"
                    opacity={active === null || active === i ? 1 : 0.55}
                  />
                  {/* Hit target: the whole column band, not just the painted bar. */}
                  <rect
                    x={M.left + i * band}
                    y={M.top}
                    width={band}
                    height={innerH}
                    fill="transparent"
                    tabIndex={0}
                    aria-label={`${formatTime(d.t)}: ${d.views} page views`}
                    onPointerEnter={() => setActive(i)}
                    onPointerLeave={() => setActive(null)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                  />
                </g>
              );
            })}
            {data.length > 0 && (
              <>
                <text className="chart__tick" x={M.left} y={HEIGHT - 6}>
                  {formatTime(data[0].t)}
                </text>
                <text className="chart__tick" x={width - M.right} y={HEIGHT - 6} textAnchor="end">
                  now
                </text>
              </>
            )}
          </svg>
          {point && active !== null && (
            <div
              className="tooltip"
              style={{ left: Math.min(Math.max(M.left + active * band + band / 2, 70), width - 70) }}
              role="status"
            >
              <p className="tooltip__row">
                <strong>{point.views}</strong>
                <span className="muted">page views at {formatTime(point.t)}</span>
              </p>
            </div>
          )}
        </div>
      )}
    </figure>
  );
}
