-- The existing senevon.in career_applications table has no `phone` column.
-- Make sure every column the new forms write exists on both tables
-- (no-ops for columns that are already there).

alter table public.contact_messages
  add column if not exists phone text,
  add column if not exists source text,
  add column if not exists user_agent text;

alter table public.career_applications
  add column if not exists role_id text,
  add column if not exists role_title text,
  add column if not exists team text,
  add column if not exists phone text,
  add column if not exists portfolio text,
  add column if not exists location text,
  add column if not exists message text,
  add column if not exists resume_url text,
  add column if not exists source text,
  add column if not exists user_agent text;

-- Refresh the API's schema cache so the new column is visible immediately.
notify pgrst, 'reload schema';
