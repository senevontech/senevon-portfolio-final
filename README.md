# Senevon portfolio

Static Next.js site (`web/`) backed by Supabase (`supabase/`). There is no app server:
the browser talks to Supabase directly, and the database enforces every permission.

```
web/        Next.js 16 static export → web/out
supabase/   Supabase CLI config + SQL migrations
_old/       earlier standalone page, kept for reference
```

## What the backend does

| Feature | How |
|---|---|
| Contact form (modal) | `submit_contact()` Postgres function → `contact_messages` |
| Career applications | Resume uploaded to Cloudinary (unsigned preset), then `submit_application()` → `career_applications` |
| Site stats | `track_pageview()` / `track_vital()` → `page_views` / `web_vitals` (cookieless) |
| `/admin` | Supabase Auth email + password; only users listed in `public.admins` can read anything |

Visitors cannot read or write any table directly. They can only call the four functions above,
which validate input and rate-limit (contact: 5/hour, applications: 3/hour per visitor).

Analytics never use cookies or browser storage. The database hashes IP + user agent with a
random salt that changes every UTC day (old salts are deleted), so visitors can't be
identified or followed across days. Raw IPs are not stored.

## Setup

### 1. Supabase

1. Create a project (or use an existing one; the migration is compatible with the older
   Senevon `contact_messages` / `career_applications` tables).
2. Apply the migration, using either of these:
   - **SQL editor:** paste `supabase/migrations/20261210120000_forms_admin_analytics.sql` and run it.
   - **CLI:** `supabase link --project-ref <ref>` then `supabase db push`.
3. **Authentication → Sign In / Providers:** turn off "Allow new users to sign up".
   Admins are created by you, never by sign-up.
4. Create an admin: **Authentication → Users → Add user** (email + password), then in the SQL editor:
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'admin@example.com';
   ```
5. Realtime is enabled for `page_views` by the migration (the admin "Realtime" panel uses it).

### 2. Cloudinary (resumes)

Settings → Upload → **Add upload preset**:
- Signing mode: **Unsigned**
- Folder: `senevon/resumes`
- Allowed formats: `pdf, doc, docx`
- Max file size: 5 MB

Note: unsigned uploads are delivered from an unguessable but public URL.

### 3. Environment

```
cp web/.env.example web/.env.local
```
Fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Project Settings → API),
`NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` and `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET`.
These values are public by design. **Never** put the `service_role` key in the web app.

### 4. Run / build

```
cd web
npm install
npm run dev      # http://localhost:3000
npm run build    # static site in web/out
```

## Local Supabase (optional)

With Docker running: `supabase start` from the repo root applies the migration to a local
stack and prints a local URL and anon key for `web/.env.local`.

## Hero (scroll story)

The landing-page hero (`web/components/hero/ScrollHero.tsx`) is a pinned, scroll-scrubbed
image sequence rendered in Blender (Cycles) from `E:\s15\3Ds\models\snv` with Poly Haven
assets. Scrolling through it plays five stages:

1. the city as a hidden-line wireframe;
2. a spark at the Senevon tower's base sends a neon ring along the ground;
3. neon climbs every building, bottom to top;
4. materials, light and the night sky sweep in;
5. the tower, wrapped in LED on all four faces, powers on: SENEVON INC.

Over the whole scroll the camera dollies in from a wide, high establishing view and zooms
from 17 mm to 24 mm (mobile 32 mm to 47 mm), staying level so verticals stay straight.
`scripts/city_v2.py` builds the city detail: brick, concrete-panel, tiled and glass
buildings with interior-mapped rooms behind the windows, shopfronts with signs, fire escapes,
roof water tanks and plant, the plaza (pavers, jacarandas, benches, lamps, bollards),
traffic lights, a bus shelter, rain and a thin volumetric haze.

Files in `web/public/hero/scroll/`:

| Path | What |
|---|---|
| `desktop/001.webp` ... `120.webp` | 1600x900 frames, used on screens wider than 4:5 |
| `mobile/001.webp` ... `120.webp` | 720x1280 frames, used on portrait screens |
| `poster-desktop.jpg`, `poster-mobile.jpg` | final frame: the still for no-JS and reduced-motion visitors |

Frames load progressively (first, stage frames, then the gaps), so the hero works while they
stream. "Skip intro" jumps past it.

To change the scene and re-render:

```bash
cd E:/s15/3Ds/models/snv/scripts
blender -b --factory-startup --python build_scroll_scene.py                       # -> senevon_scroll.blend
blender -b ../senevon_scroll.blend --python render_scroll.py -- preview desktop 1,90,150,230 50 48
blender -b ../senevon_scroll.blend --python render_scroll.py -- final desktop all 84 80    # resumable
blender -b ../senevon_scroll.blend --python render_scroll.py -- final mobile all 67 80
bash encode_scroll.sh "<repo>/web/public/hero/scroll"                             # webp + posters
```

If the stage timing changes in `build_scroll_scene.py` (`STAGES`), update `STAGE_AT` in
`ScrollHero.tsx` to match.

## After the old site is retired

The migration leaves the older senevon.in site's direct-insert access to `contact_messages`
and `career_applications` in place, so the live site keeps working while both exist.
Once only this site is live, remove that access so every submission goes through the
validated, rate-limited functions:

```sql
-- Review existing policies first:
select tablename, policyname, cmd, roles from pg_policies
where schemaname = 'public' and tablename in ('contact_messages', 'career_applications');

-- Drop the old insert policies listed above (names will differ), e.g.:
-- drop policy "<old insert policy>" on public.contact_messages;

revoke insert, update, delete on public.contact_messages from anon, authenticated;
revoke insert, update, delete on public.career_applications from anon, authenticated;
grant update (status) on public.contact_messages to authenticated;
grant update (status) on public.career_applications to authenticated;
```
