"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { Breakdown } from "./Breakdown";
import { MinuteBars } from "./charts/MinuteBars";
import { TrafficChart } from "./charts/TrafficChart";
import { formatCount, formatTime, percentChange } from "./format";
import type { Bucket, Live, Stats } from "./types";
import { Vitals } from "./Vitals";

const RANGES = [
  { key: "24h", label: "Last 24 hours", days: 0, bucket: "hour" },
  { key: "7d", label: "Last 7 days", days: 7, bucket: "day" },
  { key: "30d", label: "Last 30 days", days: 30, bucket: "day" },
  { key: "90d", label: "Last 90 days", days: 90, bucket: "day" }
] as const;

type RangeKey = (typeof RANGES)[number]["key"];

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

function rangeBounds(key: RangeKey) {
  const range = RANGES.find((r) => r.key === key)!;
  const to = new Date();
  let from: Date;
  if (range.days === 0) {
    // Last 24 whole hours, including the current one.
    from = new Date(to);
    from.setMinutes(0, 0, 0);
    from.setHours(from.getHours() - 23);
  } else {
    // N calendar days including today, from local midnight.
    from = new Date(to);
    from.setHours(0, 0, 0, 0);
    from.setDate(from.getDate() - (range.days - 1));
  }
  return { from, to, bucket: range.bucket as Bucket, label: range.label };
}

function Delta({ current, previous }: { current: number; previous: number }) {
  const change = percentChange(current, previous);
  if (change === null) return <span className="stat__delta muted">New this period</span>;
  const rounded = Math.round(change);
  if (rounded === 0) return <span className="stat__delta muted">No change vs previous period</span>;
  const up = rounded > 0;
  return (
    <span className={`stat__delta ${up ? "stat__delta--up" : "muted"}`}>
      <span aria-hidden="true">{up ? "▲" : "▼"}</span> {up ? "+" : ""}
      {rounded}% vs previous period
    </span>
  );
}

export function Overview({ supabase }: { supabase: SupabaseClient }) {
  const [rangeKey, setRangeKey] = useState<RangeKey>("7d");
  const [stats, setStats] = useState<Stats | null>(null);
  const [bucket, setBucket] = useState<Bucket>("day");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState<Live | null>(null);
  const [realtime, setRealtime] = useState<"connecting" | "on" | "off">("connecting");

  const loadStats = useCallback(async () => {
    const { from, to, bucket: b } = rangeBounds(rangeKey);
    setLoading(true);
    const { data, error: err } = await supabase.rpc("admin_stats", {
      p_from: from.toISOString(),
      p_to: to.toISOString(),
      p_bucket: b,
      p_tz: timeZone
    });
    setLoading(false);
    if (err) {
      setError("Couldn’t load statistics. Try refreshing the page.");
      return;
    }
    setError(null);
    setBucket(b);
    setStats(data as Stats);
  }, [supabase, rangeKey]);

  const loadLive = useCallback(async () => {
    const { data, error: err } = await supabase.rpc("admin_live");
    if (!err) setLive(data as Live);
  }, [supabase]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // Live panel: poll every 30 s (so "active now" decays), and refresh
  // immediately when Supabase Realtime reports a new page view.
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    loadLive();
    const timer = setInterval(loadLive, 30_000);

    const channel = supabase
      .channel("admin-page-views")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "page_views" }, () => {
        if (pending.current) return;
        pending.current = setTimeout(() => {
          pending.current = null;
          loadLive();
        }, 1500);
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") setRealtime("on");
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") setRealtime("off");
      });

    return () => {
      clearInterval(timer);
      if (pending.current) clearTimeout(pending.current);
      supabase.removeChannel(channel);
    };
  }, [supabase, loadLive]);

  const totals = stats?.totals ?? { views: 0, visitors: 0 };
  const previous = stats?.previous ?? { views: 0, visitors: 0 };
  const perVisitor = totals.visitors ? totals.views / totals.visitors : 0;
  const prevPerVisitor = previous.visitors ? previous.views / previous.visitors : 0;

  return (
    <div className="admin-stack">
      {/* Filters: one row above the charts */}
      <div className="toolbar">
        <div className="segmented" role="radiogroup" aria-label="Date range">
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              role="radio"
              aria-checked={rangeKey === r.key}
              className={rangeKey === r.key ? "is-active" : ""}
              onClick={() => setRangeKey(r.key)}
            >
              {r.label}
            </button>
          ))}
        </div>
        <span className="small muted">
          {loading ? "Loading…" : `Times in ${timeZone}`} ·{" "}
          <button type="button" className="link-button" onClick={() => loadStats()}>
            Refresh
          </button>
        </span>
      </div>

      {error && (
        <p role="alert" className="form__error">
          {error}
        </p>
      )}

      {/* Stat tiles */}
      <div className="stats">
        <div className="stat">
          <p className="stat__label">Page views</p>
          <p className="stat__value">{formatCount(totals.views)}</p>
          <Delta current={totals.views} previous={previous.views} />
        </div>
        <div className="stat">
          <p className="stat__label">Unique visitors</p>
          <p className="stat__value">{formatCount(totals.visitors)}</p>
          <Delta current={totals.visitors} previous={previous.visitors} />
        </div>
        <div className="stat">
          <p className="stat__label">Views per visitor</p>
          <p className="stat__value">{perVisitor.toFixed(1)}</p>
          <Delta current={perVisitor} previous={prevPerVisitor} />
        </div>
        <div className="stat">
          <p className="stat__label">Visitors right now</p>
          <p className="stat__value">{live ? formatCount(live.live_visitors) : "–"}</p>
          <span className="stat__delta muted">Active in the last 5 minutes</span>
        </div>
      </div>

      <section className="panel">
        <h2 className="panel__title">Traffic · {rangeBounds(rangeKey).label.toLowerCase()}</h2>
        {stats && <TrafficChart data={stats.series} bucket={bucket} />}
        <p className="small muted chart-note">
          Unique visitors are counted per day without cookies, so someone who visits on two different days counts
          twice.
        </p>
      </section>

      {/* Realtime */}
      <section className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Realtime</h2>
          <span className="small muted">
            {realtime === "on" ? "Live updates on" : realtime === "connecting" ? "Connecting…" : "Refreshing every 30 s"}
          </span>
        </div>
        {live && (
          <div className="live-grid">
            <MinuteBars data={live.minutes} />
            <div>
              <h3 className="panel__subtitle">Active pages</h3>
              {live.active_pages.length === 0 ? (
                <p className="small muted">Nobody on the site in the last 5 minutes.</p>
              ) : (
                <ul className="plain-list small">
                  {live.active_pages.map((p) => (
                    <li key={p.label} className="kv">
                      <span>{p.label}</span>
                      <span className="num">{p.visitors}</span>
                    </li>
                  ))}
                </ul>
              )}
              <h3 className="panel__subtitle">Latest page views</h3>
              <ul className="plain-list small feed">
                {live.recent.map((r) => (
                  <li key={`${r.created_at}-${r.path}`}>
                    <span className="muted num">{formatTime(r.created_at)}</span> {r.path}
                    <span className="muted">
                      {" "}
                      · {[r.referrer_host, r.device, r.browser, r.country].filter(Boolean).join(" · ") || "direct"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>

      {stats && (
        <>
          <h2 className="admin-heading">Traffic sources</h2>
          <div className="panel-grid">
            <Breakdown title="Top pages" labelHeader="Page" rows={stats.pages} />
            <Breakdown title="Referrers" labelHeader="Source" rows={stats.referrers} />
            <Breakdown
              title="Campaigns (UTM)"
              labelHeader="Source / medium / campaign"
              rows={stats.campaigns}
              empty="No visits with utm_ tags in this period."
            />
            <Breakdown title="Countries" labelHeader="Country" rows={stats.countries} countries />
          </div>

          <h2 className="admin-heading">Audience</h2>
          <div className="panel-grid panel-grid--3">
            <Breakdown title="Devices" labelHeader="Device" rows={stats.devices} />
            <Breakdown title="Browsers" labelHeader="Browser" rows={stats.browsers} />
            <Breakdown title="Operating systems" labelHeader="OS" rows={stats.os} />
          </div>

          <h2 className="admin-heading">Performance</h2>
          <p className="small muted">
            Core Web Vitals measured in real visitors’ browsers. Google rates a page by its 75th percentile.
          </p>
          <Vitals stats={stats} />
        </>
      )}
    </div>
  );
}
