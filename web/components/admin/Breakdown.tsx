import { countryName, formatCount } from "./format";
import type { BreakdownRow } from "./types";

/** A ranked list ("top pages", "referrers"...) with a thin bar for relative size. */
export function Breakdown({
  title,
  rows,
  labelHeader,
  empty = "No data for this period.",
  countries = false
}: {
  title: string;
  rows: BreakdownRow[];
  labelHeader: string;
  empty?: string;
  countries?: boolean;
}) {
  const max = Math.max(1, ...rows.map((r) => r.visitors));

  return (
    <section className="panel">
      <h3 className="panel__title">{title}</h3>
      {rows.length === 0 ? (
        <p className="small muted">{empty}</p>
      ) : (
        <table className="data-table breakdown">
          <thead>
            <tr>
              <th scope="col">{labelHeader}</th>
              <th scope="col" className="num">
                Visitors
              </th>
              <th scope="col" className="num">
                Views
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td>
                  <span className="breakdown__label" title={r.label}>
                    {countries ? countryName(r.label) : r.label}
                  </span>
                  <span className="breakdown__bar" style={{ width: `${(r.visitors / max) * 100}%` }} aria-hidden="true" />
                </td>
                <td className="num">{formatCount(r.visitors)}</td>
                <td className="num muted">{formatCount(r.views)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
