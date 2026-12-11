"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { careers } from "@/lib/content";
import { formatDateTime } from "./format";
import type { CareerApplication, ContactMessage } from "./types";

const PAGE_SIZE = 20;

type Kind = "messages" | "applications";

const CONFIG = {
  messages: {
    table: "contact_messages",
    statuses: ["new", "read", "archived"],
    noun: "messages"
  },
  applications: {
    table: "career_applications",
    statuses: ["new", "reviewing", "shortlisted", "rejected", "hired"],
    noun: "applications"
  }
} as const;

type Row = ContactMessage | CareerApplication;

function isApplication(row: Row): row is CareerApplication {
  return "resume_url" in row;
}

/** Only render user-supplied links that are plain http(s) URLs. */
function safeUrl(url: string | null) {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

function label(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function Submissions({
  supabase,
  kind,
  onChanged
}: {
  supabase: SupabaseClient;
  kind: Kind;
  onChanged: () => void;
}) {
  const config = CONFIG[kind];
  const [status, setStatus] = useState<string>("all");
  const [role, setRole] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    let request = supabase
      .from(config.table)
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);

    if (status !== "all") request = request.eq("status", status);
    if (kind === "applications" && role !== "all") {
      request = role === "general" ? request.is("role_id", null) : request.eq("role_id", role);
    }
    // Strip characters that have meaning in PostgREST filter syntax.
    const q = query.replace(/[,()*%\\:"']/g, " ").trim();
    if (q) request = request.or(`name.ilike.*${q}*,email.ilike.*${q}*`);

    const { data, count: total, error: err } = await request;
    setLoading(false);
    if (err) {
      setError(`Couldn’t load ${config.noun}.`);
      return;
    }
    setError(null);
    setRows((data ?? []) as Row[]);
    setCount(total ?? 0);
  }, [supabase, config, kind, status, role, query, page]);

  useEffect(() => {
    load();
  }, [load]);

  async function updateStatus(id: string, next: string) {
    const { error: err } = await supabase.from(config.table).update({ status: next }).eq("id", id);
    if (err) {
      setError("Couldn’t update the status.");
      return;
    }
    setRows((current) => current.map((r) => (r.id === id ? { ...r, status: next } : r)));
    onChanged();
  }

  function toggle(row: Row) {
    const opening = openId !== row.id;
    setOpenId(opening ? row.id : null);
    // Opening a new contact message marks it as read.
    if (opening && kind === "messages" && row.status === "new") updateStatus(row.id, "read");
  }

  const first = count === 0 ? 0 : page * PAGE_SIZE + 1;
  const last = Math.min(count, (page + 1) * PAGE_SIZE);

  return (
    <div className="admin-stack">
      <form
        className="toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(0);
          setQuery(search);
        }}
      >
        <label className="field field--inline">
          <span>Status</span>
          <select
            value={status}
            onChange={(e) => {
              setPage(0);
              setStatus(e.target.value);
            }}
          >
            <option value="all">All</option>
            {config.statuses.map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </select>
        </label>

        {kind === "applications" && (
          <label className="field field--inline">
            <span>Role</span>
            <select
              value={role}
              onChange={(e) => {
                setPage(0);
                setRole(e.target.value);
              }}
            >
              <option value="all">All roles</option>
              {careers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
              <option value="general">General applications</option>
            </select>
          </label>
        )}

        <label className="field field--inline field--grow">
          <span>Search</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name or email"
          />
        </label>
        <button type="submit" className="button button--ghost">
          Search
        </button>
      </form>

      {error && (
        <p role="alert" className="form__error">
          {error}
        </p>
      )}

      <p className="small muted" aria-live="polite">
        {loading ? "Loading…" : count === 0 ? `No ${config.noun} found.` : `Showing ${first}–${last} of ${count}`}
      </p>

      <ul className="submissions">
        {rows.map((row) => {
          const open = openId === row.id;
          const app = isApplication(row) ? row : null;
          const msg = !isApplication(row) ? row : null;
          const resume = app ? safeUrl(app.resume_url) : null;
          const portfolio = app ? safeUrl(app.portfolio) : null;

          return (
            <li key={row.id} className={`submission ${row.status === "new" ? "is-new" : ""}`}>
              <button
                type="button"
                className="submission__summary"
                aria-expanded={open}
                aria-controls={`detail-${row.id}`}
                onClick={() => toggle(row)}
              >
                <span className="submission__who">
                  <strong>{row.name}</strong>
                  <span className="muted"> · {row.email}</span>
                </span>
                <span className="submission__what muted">
                  {app ? app.role_title || "General application" : msg?.message}
                </span>
                <span className="submission__meta small">
                  <span className={`badge badge--${row.status}`}>{label(row.status)}</span>
                  <span className="muted">{formatDateTime(row.created_at)}</span>
                </span>
              </button>

              {open && (
                <div id={`detail-${row.id}`} className="submission__detail">
                  <dl className="details">
                    <div>
                      <dt>Email</dt>
                      <dd>
                        <a href={`mailto:${row.email}`}>{row.email}</a>
                      </dd>
                    </div>
                    {row.phone && (
                      <div>
                        <dt>Phone</dt>
                        <dd>
                          <a href={`tel:${row.phone.replace(/[^\d+]/g, "")}`}>{row.phone}</a>
                        </dd>
                      </div>
                    )}
                    {app && (
                      <>
                        <div>
                          <dt>Role</dt>
                          <dd>
                            {app.role_title || "General application"}
                            {app.team ? ` · ${app.team}` : ""}
                          </dd>
                        </div>
                        {app.location && (
                          <div>
                            <dt>Location</dt>
                            <dd>{app.location}</dd>
                          </div>
                        )}
                        <div>
                          <dt>Resume</dt>
                          <dd>
                            {resume ? (
                              <a href={resume} target="_blank" rel="noopener noreferrer">
                                Open resume
                              </a>
                            ) : (
                              <span className="muted">None</span>
                            )}
                          </dd>
                        </div>
                        {portfolio && (
                          <div>
                            <dt>Portfolio</dt>
                            <dd>
                              <a href={portfolio} target="_blank" rel="noopener noreferrer nofollow">
                                {portfolio}
                              </a>
                            </dd>
                          </div>
                        )}
                      </>
                    )}
                    {row.source && (
                      <div>
                        <dt>Sent from</dt>
                        <dd>{row.source}</dd>
                      </div>
                    )}
                  </dl>

                  {(msg?.message || app?.message) && (
                    <p className="submission__message">{msg?.message || app?.message}</p>
                  )}

                  <div className="toolbar">
                    <label className="field field--inline">
                      <span>Status</span>
                      <select value={row.status} onChange={(e) => updateStatus(row.id, e.target.value)}>
                        {config.statuses.map((s) => (
                          <option key={s} value={s}>
                            {label(s)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <a
                      className="button button--ghost"
                      href={`mailto:${row.email}?subject=${encodeURIComponent(
                        app ? `Your application to Senevon${app.role_title ? `: ${app.role_title}` : ""}` : "Re: your message to Senevon"
                      )}`}
                    >
                      Reply by email
                    </a>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {count > PAGE_SIZE && (
        <div className="toolbar">
          <button type="button" className="button button--ghost" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <button
            type="button"
            className="button button--ghost"
            disabled={last >= count}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
