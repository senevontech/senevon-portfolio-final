import type { Stats, VitalRow } from "./types";

// Thresholds from web.dev: [good up to, poor above].
const METRICS: { key: VitalRow["metric"]; name: string; about: string; good: number; poor: number }[] = [
  { key: "LCP", name: "Largest Contentful Paint", about: "How fast the main content appears", good: 2500, poor: 4000 },
  { key: "INP", name: "Interaction to Next Paint", about: "How quickly the page responds to input", good: 200, poor: 500 },
  { key: "CLS", name: "Cumulative Layout Shift", about: "How much the layout jumps while loading", good: 0.1, poor: 0.25 },
  { key: "FCP", name: "First Contentful Paint", about: "When the first text or image shows", good: 1800, poor: 3000 },
  { key: "TTFB", name: "Time to First Byte", about: "How fast the server starts responding", good: 800, poor: 1800 }
];

const RATING = {
  good: { label: "Good", icon: "✓", color: "var(--status-good)", ink: "#ffffff" },
  "needs-improvement": { label: "Needs improvement", icon: "!", color: "var(--status-warning)", ink: "#0b0b0b" },
  poor: { label: "Poor", icon: "✕", color: "var(--status-critical)", ink: "#ffffff" }
} as const;

function formatValue(metric: VitalRow["metric"], v: number) {
  if (metric === "CLS") return v.toFixed(2);
  return v >= 1000 ? `${(v / 1000).toFixed(2)} s` : `${Math.round(v)} ms`;
}

function rate(v: number, good: number, poor: number): keyof typeof RATING {
  if (v <= good) return "good";
  if (v <= poor) return "needs-improvement";
  return "poor";
}

/** Core Web Vitals at the 75th percentile, as Google assesses them. */
export function Vitals({ stats }: { stats: Stats }) {
  const byMetric = new Map(stats.vitals.map((v) => [v.metric, v]));

  return (
    <>
      <div className="vitals">
        {METRICS.map((m) => {
          const row = byMetric.get(m.key);
          if (!row) {
            return (
              <article key={m.key} className="panel vital">
                <h3 className="panel__title">
                  {m.key} <span className="muted">· {m.name}</span>
                </h3>
                <p className="small muted">No measurements yet.</p>
              </article>
            );
          }
          const r = RATING[rate(row.p75, m.good, m.poor)];
          const total = row.good + row.needs_improvement + row.poor || 1;
          const parts = [
            { key: "good", n: row.good, ...RATING.good },
            { key: "ni", n: row.needs_improvement, ...RATING["needs-improvement"] },
            { key: "poor", n: row.poor, ...RATING.poor }
          ];
          return (
            <article key={m.key} className="panel vital">
              <h3 className="panel__title">
                {m.key} <span className="muted">· {m.name}</span>
              </h3>
              <p className="vital__value">{formatValue(m.key, row.p75)}</p>
              <p className="vital__status small">
                <span className="status-icon" style={{ background: r.color, color: r.ink }} aria-hidden="true">
                  {r.icon}
                </span>
                {r.label} <span className="muted">· 75th percentile of {row.samples.toLocaleString("en")} visits</span>
              </p>
              <div
                className="segbar"
                role="img"
                aria-label={parts.map((p) => `${p.label} ${Math.round((p.n / total) * 100)}%`).join(", ")}
              >
                {parts.map((p) =>
                  p.n > 0 ? (
                    <span
                      key={p.key}
                      style={{ flexGrow: p.n, background: p.color }}
                      title={`${p.label}: ${Math.round((p.n / total) * 100)}%`}
                    />
                  ) : null
                )}
              </div>
              <ul className="segbar__legend small muted">
                {parts.map((p) => (
                  <li key={p.key}>
                    <span className="legend__dot" style={{ background: p.color }} aria-hidden="true" />
                    {p.label} {Math.round((p.n / total) * 100)}%
                  </li>
                ))}
              </ul>
              <p className="small muted">{m.about}.</p>
            </article>
          );
        })}
      </div>

      <section className="panel">
        <h3 className="panel__title">Slowest pages by LCP</h3>
        {stats.slow_pages.length === 0 ? (
          <p className="small muted">No measurements yet.</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Page</th>
                <th scope="col" className="num">
                  LCP (p75)
                </th>
                <th scope="col" className="num">
                  Visits measured
                </th>
              </tr>
            </thead>
            <tbody>
              {stats.slow_pages.map((p) => (
                <tr key={p.label}>
                  <td>{p.label}</td>
                  <td className="num">{formatValue("LCP", p.p75)}</td>
                  <td className="num muted">{p.samples.toLocaleString("en")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
