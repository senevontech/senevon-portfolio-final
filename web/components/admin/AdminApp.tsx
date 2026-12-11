"use client";

import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { Overview } from "./Overview";
import { Submissions } from "./Submissions";
import { getSupabase } from "./supabase";

type AuthState =
  | { kind: "loading" }
  | { kind: "signed-out" }
  | { kind: "not-admin"; email: string }
  | { kind: "admin"; email: string };

export function AdminApp() {
  const [supabase] = useState(() => getSupabase());
  const [auth, setAuth] = useState<AuthState>({ kind: "loading" });

  const resolve = useCallback(
    async (session: Session | null) => {
      if (!supabase || !session) {
        setAuth({ kind: "signed-out" });
        return;
      }
      // RLS only lets a user see their own row in `admins`.
      const { data } = await supabase.from("admins").select("user_id").eq("user_id", session.user.id).maybeSingle();
      const email = session.user.email ?? "";
      setAuth(data ? { kind: "admin", email } : { kind: "not-admin", email });
    },
    [supabase]
  );

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => resolve(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION") return;
      // Don't call Supabase inside this callback (it can deadlock); defer instead.
      setTimeout(() => resolve(session), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [supabase, resolve]);

  if (!supabase) {
    return (
      <Centered>
        <h1 className="h3">Admin is not configured</h1>
        <p className="muted">
          Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{" "}
          <code>web/.env.local</code>, then rebuild.
        </p>
      </Centered>
    );
  }

  if (auth.kind === "loading") {
    return (
      <Centered>
        <p className="muted">Loading…</p>
      </Centered>
    );
  }

  if (auth.kind === "signed-out") return <Login supabase={supabase} />;

  if (auth.kind === "not-admin") {
    return (
      <Centered>
        <h1 className="h3">No admin access</h1>
        <p className="muted">{auth.email} is signed in but isn’t an admin.</p>
        <button type="button" className="button" onClick={() => supabase.auth.signOut()}>
          Sign out
        </button>
      </Centered>
    );
  }

  return <Dashboard supabase={supabase} email={auth.email} />;
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className="admin-center">
      <div className="admin-center__box stack">{children}</div>
    </main>
  );
}

function Login({ supabase }: { supabase: SupabaseClient }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithPassword({
      email: String(data.get("email") ?? "").trim(),
      password: String(data.get("password") ?? "")
    });
    setBusy(false);
    if (err) setError("Email or password is incorrect.");
  }

  return (
    <Centered>
      <p className="eyebrow">Senevon</p>
      <h1 className="h3">Admin sign in</h1>
      <form className="form" onSubmit={onSubmit}>
        <label className="field">
          <span>Email</span>
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label className="field">
          <span>Password</span>
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        {error && (
          <p role="alert" className="form__error">
            {error}
          </p>
        )}
        <button type="submit" className="button" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </Centered>
  );
}

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "messages", label: "Messages" },
  { key: "applications", label: "Applications" }
] as const;

type TabKey = (typeof TABS)[number]["key"];

function tabFromHash(): TabKey {
  const hash = typeof window === "undefined" ? "" : window.location.hash.slice(1);
  return TABS.some((t) => t.key === hash) ? (hash as TabKey) : "overview";
}

function Dashboard({ supabase, email }: { supabase: SupabaseClient; email: string }) {
  const [tab, setTab] = useState<TabKey>("overview");
  const [newCounts, setNewCounts] = useState({ messages: 0, applications: 0 });

  // The tab lives in the URL hash so it survives reloads (static export: no server routing).
  useEffect(() => {
    const sync = () => setTab(tabFromHash());
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  const loadCounts = useCallback(async () => {
    const [m, a] = await Promise.all([
      supabase.from("contact_messages").select("id", { count: "exact", head: true }).eq("status", "new"),
      supabase.from("career_applications").select("id", { count: "exact", head: true }).eq("status", "new")
    ]);
    setNewCounts({ messages: m.count ?? 0, applications: a.count ?? 0 });
  }, [supabase]);

  useEffect(() => {
    loadCounts();
  }, [loadCounts]);

  return (
    <div className="admin">
      <header className="admin-header">
        <div className="admin-container admin-header__inner">
          <p className="admin-brand">
            <Logo className="logo--admin" /> <span className="muted">admin</span>
          </p>
          <nav aria-label="Admin" className="admin-tabs">
            {TABS.map((t) => {
              const n = t.key === "messages" ? newCounts.messages : t.key === "applications" ? newCounts.applications : 0;
              return (
                <a key={t.key} href={`#${t.key}`} aria-current={tab === t.key ? "page" : undefined}>
                  {t.label}
                  {n > 0 && (
                    <span className="count" aria-label={`${n} new`}>
                      {n}
                    </span>
                  )}
                </a>
              );
            })}
          </nav>
          <p className="small muted admin-header__user">
            {email} ·{" "}
            <button type="button" className="link-button" onClick={() => supabase.auth.signOut()}>
              Sign out
            </button>
          </p>
        </div>
      </header>

      <main id="main" className="admin-container admin-main">
        <h1 className="h2 admin-title">{TABS.find((t) => t.key === tab)?.label}</h1>
        {tab === "overview" && <Overview supabase={supabase} />}
        {tab === "messages" && <Submissions key="messages" supabase={supabase} kind="messages" onChanged={loadCounts} />}
        {tab === "applications" && (
          <Submissions key="applications" supabase={supabase} kind="applications" onChanged={loadCounts} />
        )}
      </main>
    </div>
  );
}
