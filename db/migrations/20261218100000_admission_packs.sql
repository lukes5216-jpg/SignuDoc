-- Admission packs: the School invites a family, one parent fills in the
-- admission form at a private link, and the app fills the admission pack
-- with the answers and sends it to that parent to sign (then to the School).
-- Only used when ADMISSIONS_ENABLED is set. See src/lib/admissions/.
--
-- * admission_packs: one per invitation. The link's token is kept only as
--   its SHA-256 hash. answers is the form as the parent left it.
-- * admission_pack_files: what the parent uploaded (court orders,
--   immunisation pages, ID copies, action plans), kept in storage.

create table if not exists public.admission_packs (
  id text primary key,
  created_by text references public."user"(id) on delete set null,
  status text not null check (
    status in ('invited', 'in_progress', 'sent_for_signing', 'cancelled')
  ),
  token_hash text not null unique check (length(token_hash) = 64),
  token_expires_at bigint not null,
  parent_name text not null check (length(btrim(parent_name)) between 1 and 120),
  parent_email text not null check (length(btrim(parent_email)) between 3 and 254),
  child_name text check (child_name is null or length(child_name) <= 120),
  school_values jsonb not null,
  answers jsonb not null default '{}'::jsonb,
  envelope_id text references public.envelopes(id) on delete set null,
  invited_at bigint not null,
  last_saved_at bigint,
  submitted_at bigint,
  created_at bigint not null,
  updated_at bigint not null
);

create index if not exists admission_packs_created_idx
  on public.admission_packs (created_at desc);

create table if not exists public.admission_pack_files (
  id text primary key,
  pack_id text not null references public.admission_packs(id) on delete cascade,
  storage_key text not null,
  file_name text not null check (length(file_name) between 1 and 200),
  content_type text not null,
  size_bytes integer not null check (size_bytes > 0),
  created_at bigint not null
);

create index if not exists admission_pack_files_pack_idx
  on public.admission_pack_files (pack_id, created_at);
