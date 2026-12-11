-- =============================================================================
-- Senevon portfolio: contact form, career applications, admin access,
-- and cookieless site analytics.
--
-- Security model
--   * Visitors (anon role) can NOT read or write any table directly.
--     They can only call the SECURITY DEFINER functions submit_contact,
--     submit_application, track_pageview and track_vital, which validate
--     input and rate-limit per visitor.
--   * Admins are Supabase Auth users listed in public.admins. RLS lets them
--     read submissions/analytics and change a submission's status.
--
-- Analytics privacy
--   * No cookies or browser storage. A visitor is identified by
--     sha256(daily_salt | ip | user_agent). The salt is random, rotates every
--     UTC day and old salts are deleted, so hashes can't be reversed or linked
--     across days. Raw IP addresses are never stored.
--
-- Written to be safe on a project that already has the older Senevon
-- contact_messages / career_applications / admins tables and is_admin()
-- (create if not exists + add column if not exists; existing policies and
-- table privileges on the two submission tables are left alone).
-- =============================================================================

-- Private schema: not exposed through the Data API ---------------------------
create schema if not exists private;
revoke all on schema private from public;

-- Read one HTTP request header (set by PostgREST on API calls).
create or replace function private.request_header(p_name text)
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(current_setting('request.headers', true), '')::json ->> p_name
$$;

-- Best-effort client IP, as forwarded by Supabase's API gateway.
create or replace function private.client_ip()
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(
    nullif(btrim(private.request_header('cf-connecting-ip')), ''),
    nullif(btrim(split_part(private.request_header('x-forwarded-for'), ',', 1)), ''),
    nullif(btrim(private.request_header('x-real-ip')), ''),
    'unknown'
  )
$$;

create table if not exists private.daily_salts (
  day date primary key,
  salt text not null
);

-- Today's salt (UTC). Creates it on first use and deletes older ones.
create or replace function private.daily_salt()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'utc')::date;
  v_salt text;
begin
  select salt into v_salt from private.daily_salts where day = v_day;
  if v_salt is null then
    insert into private.daily_salts (day, salt)
    values (v_day, gen_random_uuid()::text || gen_random_uuid()::text)
    on conflict (day) do nothing;
    delete from private.daily_salts where day < v_day;
    select salt into v_salt from private.daily_salts where day = v_day;
  end if;
  return v_salt;
end;
$$;

-- Anonymous, daily-rotating visitor id.
create or replace function private.visitor_hash()
returns text
language sql
volatile
set search_path = ''
as $$
  select left(encode(sha256(convert_to(
    private.daily_salt() || '|' || private.client_ip() || '|' ||
    coalesce(private.request_header('user-agent'), ''), 'UTF8')), 'hex'), 32)
$$;

-- Raise an error PostgREST turns into the given HTTP status (PT400 -> 400).
create or replace function private.fail(p_code text, p_status int default 400)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception '%', p_code using errcode = 'PT' || p_status::text;
end;
$$;

-- Trim, turn '' into null and cap length.
create or replace function private.clean(p_value text, p_max int)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(left(btrim(coalesce(p_value, '')), p_max), '')
$$;

-- Admins ----------------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;

drop policy if exists "admins_select_own" on public.admins;
create policy "admins_select_own" on public.admins
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()))
$$;

revoke execute on function public.is_admin() from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated;

-- Contact messages ------------------------------------------------------------
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text,
  message text not null,
  source text,
  user_agent text,
  created_at timestamptz default now()
);

alter table public.contact_messages add column if not exists status text not null default 'new';
alter table public.contact_messages add column if not exists client_hash text;

create index if not exists contact_messages_created_at_idx on public.contact_messages (created_at desc);
create index if not exists contact_messages_client_hash_idx on public.contact_messages (client_hash, created_at);

alter table public.contact_messages enable row level security;

drop policy if exists "admins_read_contact_messages" on public.contact_messages;
create policy "admins_read_contact_messages" on public.contact_messages
  for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "admins_update_contact_messages" on public.contact_messages;
create policy "admins_update_contact_messages" on public.contact_messages
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()) and status in ('new', 'read', 'archived'));

-- Table privileges are left as they are: the current senevon.in site may still
-- insert directly (through its own RLS policies). The new site only uses
-- submit_contact(). See README "After the old site is retired" to lock down.
grant select on public.contact_messages to authenticated;
grant update (status) on public.contact_messages to authenticated;

-- Career applications ---------------------------------------------------------
create table if not exists public.career_applications (
  id uuid primary key default gen_random_uuid(),
  role_id text,
  role_title text,
  team text,
  name text not null,
  email text not null,
  phone text,
  portfolio text,
  location text,
  message text,
  resume_url text,
  source text,
  user_agent text,
  created_at timestamptz default now()
);

alter table public.career_applications add column if not exists status text not null default 'new';
alter table public.career_applications add column if not exists client_hash text;

create index if not exists career_applications_created_at_idx on public.career_applications (created_at desc);
create index if not exists career_applications_client_hash_idx on public.career_applications (client_hash, created_at);

alter table public.career_applications enable row level security;

drop policy if exists "admins_read_career_applications" on public.career_applications;
create policy "admins_read_career_applications" on public.career_applications
  for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "admins_update_career_applications" on public.career_applications;
create policy "admins_update_career_applications" on public.career_applications
  for update to authenticated
  using ((select public.is_admin()))
  with check (
    (select public.is_admin())
    and status in ('new', 'reviewing', 'shortlisted', 'rejected', 'hired')
  );

-- Same as contact_messages: existing privileges are left untouched.
grant select on public.career_applications to authenticated;
grant update (status) on public.career_applications to authenticated;

-- Public form endpoints -------------------------------------------------------
create or replace function public.submit_contact(
  p_name text,
  p_email text,
  p_message text,
  p_phone text default null,
  p_source text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_hash text := private.visitor_hash();
  v_name text := private.clean(p_name, 200);
  v_email text := lower(private.clean(p_email, 300));
  v_phone text := private.clean(p_phone, 60);
  v_message text := private.clean(p_message, 6000);
begin
  if v_name is null or char_length(v_name) > 120 then
    perform private.fail('invalid_name');
  end if;
  if v_email is null or char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    perform private.fail('invalid_email');
  end if;
  if v_phone is not null and (char_length(v_phone) > 40 or v_phone !~ '^[0-9+()\-.\s]+$') then
    perform private.fail('invalid_phone');
  end if;
  if v_message is null or char_length(v_message) > 5000 then
    perform private.fail('invalid_message');
  end if;

  if (
    select count(*) from public.contact_messages
    where client_hash = v_hash and created_at > now() - interval '1 hour'
  ) >= 5 then
    perform private.fail('rate_limited', 429);
  end if;

  insert into public.contact_messages (name, email, phone, message, source, user_agent, client_hash)
  values (
    v_name, v_email, v_phone, v_message,
    private.clean(p_source, 300),
    private.clean(private.request_header('user-agent'), 500),
    v_hash
  );
end;
$$;

create or replace function public.submit_application(
  p_name text,
  p_email text,
  p_role_id text default null,
  p_role_title text default null,
  p_team text default null,
  p_phone text default null,
  p_location text default null,
  p_portfolio text default null,
  p_resume_url text default null,
  p_message text default null,
  p_source text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_hash text := private.visitor_hash();
  v_name text := private.clean(p_name, 200);
  v_email text := lower(private.clean(p_email, 300));
  v_phone text := private.clean(p_phone, 60);
  v_portfolio text := private.clean(p_portfolio, 600);
  v_resume text := private.clean(p_resume_url, 600);
  v_message text := private.clean(p_message, 6000);
begin
  if v_name is null or char_length(v_name) > 120 then
    perform private.fail('invalid_name');
  end if;
  if v_email is null or char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    perform private.fail('invalid_email');
  end if;
  if v_phone is not null and (char_length(v_phone) > 40 or v_phone !~ '^[0-9+()\-.\s]+$') then
    perform private.fail('invalid_phone');
  end if;
  if v_portfolio is not null and (char_length(v_portfolio) > 500 or v_portfolio !~* '^https?://') then
    perform private.fail('invalid_portfolio');
  end if;
  -- Resumes are uploaded to Cloudinary by the browser first.
  if v_resume is null or char_length(v_resume) > 500 or v_resume !~ '^https://res\.cloudinary\.com/' then
    perform private.fail('invalid_resume');
  end if;
  if v_message is not null and char_length(v_message) > 5000 then
    perform private.fail('invalid_message');
  end if;

  if (
    select count(*) from public.career_applications
    where client_hash = v_hash and created_at > now() - interval '1 hour'
  ) >= 3 then
    perform private.fail('rate_limited', 429);
  end if;

  insert into public.career_applications (
    role_id, role_title, team, name, email, phone, location, portfolio,
    resume_url, message, source, user_agent, client_hash
  )
  values (
    private.clean(p_role_id, 100),
    private.clean(p_role_title, 200),
    private.clean(p_team, 100),
    v_name, v_email, v_phone,
    private.clean(p_location, 120),
    v_portfolio, v_resume, v_message,
    private.clean(p_source, 300),
    private.clean(private.request_header('user-agent'), 500),
    v_hash
  );
end;
$$;

revoke execute on function public.submit_contact(text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.submit_application(text, text, text, text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_contact(text, text, text, text, text) to anon, authenticated;
grant execute on function public.submit_application(text, text, text, text, text, text, text, text, text, text, text) to anon, authenticated;

-- Analytics tables ------------------------------------------------------------
create table if not exists public.page_views (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  visitor_id text not null,
  path text not null,
  referrer_host text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  device text,
  browser text,
  os text,
  country text,
  screen_width int
);

create index if not exists page_views_created_at_idx on public.page_views (created_at);
create index if not exists page_views_visitor_idx on public.page_views (visitor_id, created_at);

create table if not exists public.web_vitals (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  visitor_id text not null,
  path text not null,
  metric text not null,
  value double precision not null,
  rating text,
  device text
);

create index if not exists web_vitals_created_at_idx on public.web_vitals (created_at);
create index if not exists web_vitals_visitor_idx on public.web_vitals (visitor_id, created_at);

alter table public.page_views enable row level security;
alter table public.web_vitals enable row level security;

drop policy if exists "admins_read_page_views" on public.page_views;
create policy "admins_read_page_views" on public.page_views
  for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "admins_read_web_vitals" on public.web_vitals;
create policy "admins_read_web_vitals" on public.web_vitals
  for select to authenticated
  using ((select public.is_admin()));

revoke all on public.page_views from anon, authenticated;
revoke all on public.web_vitals from anon, authenticated;
grant select on public.page_views to authenticated;
grant select on public.web_vitals to authenticated;

-- Realtime: the admin dashboard listens for new page views (RLS applies).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'page_views'
     ) then
    alter publication supabase_realtime add table public.page_views;
  end if;
end;
$$;

-- Known crawlers and automated browsers are not counted.
create or replace function private.is_bot()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(private.request_header('user-agent'), '') = ''
      or private.request_header('user-agent') ~* '(bot|crawl|spider|slurp|headless|lighthouse|pagespeed|pingdom|uptime|preview|facebookexternalhit|curl|wget|python-requests)'
$$;

-- Analytics endpoints ---------------------------------------------------------
create or replace function public.track_pageview(
  p_path text,
  p_referrer text default null,
  p_utm_source text default null,
  p_utm_medium text default null,
  p_utm_campaign text default null,
  p_device text default null,
  p_browser text default null,
  p_os text default null,
  p_screen_width int default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_path text := private.clean(p_path, 300);
  v_ref text;
  v_origin text;
  v_country text;
  v_visitor text;
begin
  if v_path is null or left(v_path, 1) <> '/' or v_path like '/admin%' or private.is_bot() then
    return;
  end if;

  v_visitor := private.visitor_hash();

  -- At most 60 page views per visitor per minute; extra calls are ignored.
  if (
    select count(*) from public.page_views
    where visitor_id = v_visitor and created_at > now() - interval '1 minute'
  ) >= 60 then
    return;
  end if;

  -- Keep only the referrer's host, without "www.", and drop self-referrals.
  v_ref := lower(substring(p_referrer from '^https?://([^/:?#]+)'));
  v_ref := regexp_replace(v_ref, '^www\.', '');
  v_origin := regexp_replace(lower(substring(private.request_header('origin') from '^https?://([^/:?#]+)')), '^www\.', '');
  if v_ref = v_origin then
    v_ref := null;
  end if;

  v_country := upper(private.clean(private.request_header('cf-ipcountry'), 2));
  if v_country in ('XX', 'T1') then
    v_country := null;
  end if;

  insert into public.page_views (
    visitor_id, path, referrer_host, utm_source, utm_medium, utm_campaign,
    device, browser, os, country, screen_width
  )
  values (
    v_visitor,
    v_path,
    left(v_ref, 120),
    lower(private.clean(p_utm_source, 80)),
    lower(private.clean(p_utm_medium, 80)),
    lower(private.clean(p_utm_campaign, 120)),
    case when p_device in ('desktop', 'mobile', 'tablet') then p_device end,
    private.clean(p_browser, 40),
    private.clean(p_os, 40),
    v_country,
    case when p_screen_width between 1 and 10000 then p_screen_width end
  );
end;
$$;

create or replace function public.track_vital(
  p_path text,
  p_metric text,
  p_value double precision,
  p_rating text default null,
  p_device text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_path text := private.clean(p_path, 300);
  v_visitor text;
begin
  if v_path is null or left(v_path, 1) <> '/' or v_path like '/admin%' or private.is_bot()
     or p_metric not in ('LCP', 'INP', 'CLS', 'FCP', 'TTFB')
     or p_value is null or p_value < 0 or p_value > 120000 then
    return;
  end if;

  v_visitor := private.visitor_hash();

  if (
    select count(*) from public.web_vitals
    where visitor_id = v_visitor and created_at > now() - interval '1 minute'
  ) >= 120 then
    return;
  end if;

  insert into public.web_vitals (visitor_id, path, metric, value, rating, device)
  values (
    v_visitor,
    v_path,
    p_metric,
    p_value,
    case when p_rating in ('good', 'needs-improvement', 'poor') then p_rating end,
    case when p_device in ('desktop', 'mobile', 'tablet') then p_device end
  );
end;
$$;

revoke execute on function public.track_pageview(text, text, text, text, text, text, text, text, int) from public, anon, authenticated;
revoke execute on function public.track_vital(text, text, double precision, text, text) from public, anon, authenticated;
grant execute on function public.track_pageview(text, text, text, text, text, text, text, text, int) to anon, authenticated;
grant execute on function public.track_vital(text, text, double precision, text, text) to anon, authenticated;

-- Admin dashboard queries -----------------------------------------------------

-- Stats for a time range. Buckets are 'hour' or 'day' in the admin's time zone.
create or replace function public.admin_stats(
  p_from timestamptz,
  p_to timestamptz,
  p_bucket text default 'day',
  p_tz text default 'UTC'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_prev_from timestamptz := p_from - (p_to - p_from);
  v_step interval;
  v_result jsonb;
begin
  if not public.is_admin() then
    perform private.fail('forbidden', 403);
  end if;
  if p_bucket not in ('hour', 'day') or p_to <= p_from or p_to - p_from > interval '400 days' then
    perform private.fail('invalid_range');
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then
    perform private.fail('invalid_timezone');
  end if;
  v_step := ('1 ' || p_bucket)::interval;

  with
  pv as (
    select * from public.page_views where created_at >= p_from and created_at < p_to
  ),
  wv as (
    select * from public.web_vitals where created_at >= p_from and created_at < p_to
  ),
  buckets as (
    select b as t
    from generate_series(
      date_trunc(p_bucket, p_from at time zone p_tz),
      date_trunc(p_bucket, (p_to - interval '1 microsecond') at time zone p_tz),
      v_step
    ) as b
  ),
  per_bucket as (
    select date_trunc(p_bucket, created_at at time zone p_tz) as t,
           count(*) as views,
           count(distinct visitor_id) as visitors
    from pv
    group by 1
  )
  select jsonb_build_object(
    'totals', (
      select jsonb_build_object('views', count(*), 'visitors', count(distinct visitor_id)) from pv
    ),
    'previous', (
      select jsonb_build_object('views', count(*), 'visitors', count(distinct visitor_id))
      from public.page_views
      where created_at >= v_prev_from and created_at < p_from
    ),
    'series', (
      select coalesce(jsonb_agg(jsonb_build_object(
               't', to_char(b.t, 'YYYY-MM-DD"T"HH24:MI'),
               'views', coalesce(s.views, 0),
               'visitors', coalesce(s.visitors, 0)
             ) order by b.t), '[]'::jsonb)
      from buckets b
      left join per_bucket s on s.t = b.t
    ),
    'pages', (
      select coalesce(jsonb_agg(x order by x.views desc, x.label), '[]'::jsonb) from (
        select path as label, count(*) as views, count(distinct visitor_id) as visitors
        from pv group by path order by views desc limit 10
      ) x
    ),
    'referrers', (
      select coalesce(jsonb_agg(x order by x.views desc, x.label), '[]'::jsonb) from (
        select coalesce(referrer_host, 'Direct / none') as label, count(*) as views,
               count(distinct visitor_id) as visitors
        from pv group by 1 order by views desc limit 10
      ) x
    ),
    'campaigns', (
      select coalesce(jsonb_agg(x order by x.views desc, x.label), '[]'::jsonb) from (
        select concat_ws(' / ', utm_source, utm_medium, utm_campaign) as label, count(*) as views,
               count(distinct visitor_id) as visitors
        from pv where utm_source is not null group by 1 order by views desc limit 10
      ) x
    ),
    'countries', (
      select coalesce(jsonb_agg(x order by x.views desc, x.label), '[]'::jsonb) from (
        select coalesce(country, 'Unknown') as label, count(*) as views,
               count(distinct visitor_id) as visitors
        from pv group by 1 order by views desc limit 10
      ) x
    ),
    'devices', (
      select coalesce(jsonb_agg(x order by x.views desc, x.label), '[]'::jsonb) from (
        select coalesce(device, 'Unknown') as label, count(*) as views,
               count(distinct visitor_id) as visitors
        from pv group by 1 order by views desc limit 10
      ) x
    ),
    'browsers', (
      select coalesce(jsonb_agg(x order by x.views desc, x.label), '[]'::jsonb) from (
        select coalesce(browser, 'Unknown') as label, count(*) as views,
               count(distinct visitor_id) as visitors
        from pv group by 1 order by views desc limit 10
      ) x
    ),
    'os', (
      select coalesce(jsonb_agg(x order by x.views desc, x.label), '[]'::jsonb) from (
        select coalesce(os, 'Unknown') as label, count(*) as views,
               count(distinct visitor_id) as visitors
        from pv group by 1 order by views desc limit 10
      ) x
    ),
    'vitals', (
      select coalesce(jsonb_agg(v order by v.metric), '[]'::jsonb) from (
        select metric,
               count(*) as samples,
               percentile_cont(0.75) within group (order by value) as p75,
               count(*) filter (where rating = 'good') as good,
               count(*) filter (where rating = 'needs-improvement') as needs_improvement,
               count(*) filter (where rating = 'poor') as poor
        from wv group by metric
      ) v
    ),
    'slow_pages', (
      select coalesce(jsonb_agg(x order by x.p75 desc), '[]'::jsonb) from (
        select path as label,
               percentile_cont(0.75) within group (order by value) as p75,
               count(*) as samples
        from wv where metric = 'LCP'
        group by path order by p75 desc limit 5
      ) x
    )
  )
  into v_result;

  return v_result;
end;
$$;

-- Live view: visitors active in the last 5 minutes, plus the last 30 minutes.
create or replace function public.admin_live()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := date_trunc('minute', now());
  v_result jsonb;
begin
  if not public.is_admin() then
    perform private.fail('forbidden', 403);
  end if;

  with recent as (
    select * from public.page_views where created_at >= v_now - interval '29 minutes'
  )
  select jsonb_build_object(
    'live_visitors', (
      select count(distinct visitor_id) from recent where created_at > now() - interval '5 minutes'
    ),
    'minutes', (
      select coalesce(jsonb_agg(jsonb_build_object('t', m, 'views', coalesce(c.views, 0)) order by m), '[]'::jsonb)
      from generate_series(v_now - interval '29 minutes', v_now, interval '1 minute') as m
      left join (
        select date_trunc('minute', created_at) as t, count(*) as views from recent group by 1
      ) c on c.t = m
    ),
    'active_pages', (
      select coalesce(jsonb_agg(x order by x.visitors desc, x.label), '[]'::jsonb) from (
        select path as label, count(distinct visitor_id) as visitors
        from recent where created_at > now() - interval '5 minutes'
        group by path order by visitors desc limit 8
      ) x
    ),
    'recent', (
      select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
        select created_at, path, referrer_host, device, browser, country
        from public.page_views order by created_at desc limit 12
      ) x
    )
  )
  into v_result;

  return v_result;
end;
$$;

revoke execute on function public.admin_stats(timestamptz, timestamptz, text, text) from public, anon, authenticated;
revoke execute on function public.admin_live() from public, anon, authenticated;
grant execute on function public.admin_stats(timestamptz, timestamptz, text, text) to authenticated;
grant execute on function public.admin_live() to authenticated;

-- Private helpers are only called from the SECURITY DEFINER functions above.
revoke all on all functions in schema private from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
