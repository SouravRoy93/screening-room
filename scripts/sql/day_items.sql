-- ─────────────────────────────────────────────────────────────────────────────
-- Day plans — what a member has put in each day, so it follows them to any
-- device they sign in on.
-- Apply in Supabase → SQL Editor (or via the Supabase MCP apply_migration).
-- Migration name suggestion: day_items. Idempotent: re-running is harmless.
--
-- One row per planned item, not per day, so two devices adding to the same day
-- keep both additions. The browser makes the id and keeps its own copy; see
-- lib/day-store.ts.
--
-- `day` is the key the app uses ('2026-12-23'), and that day runs 4am to 4am,
-- so it is text rather than a calendar date. `item` is the DayItem from
-- lib/day.ts as is: the app validates it on the way in, and nothing queries it.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.day_items (
  user_id     uuid        not null references auth.users(id) on delete cascade,
  id          text        not null,
  day         text        not null check (day ~ '^\d{4}-\d{2}-\d{2}$'),
  item        jsonb       not null,
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.day_items enable row level security;

drop policy if exists "own day: select" on public.day_items;
create policy "own day: select" on public.day_items
  for select using (auth.uid() = user_id);

drop policy if exists "own day: insert" on public.day_items;
create policy "own day: insert" on public.day_items
  for insert with check (auth.uid() = user_id);

drop policy if exists "own day: update" on public.day_items;
create policy "own day: update" on public.day_items
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own day: delete" on public.day_items;
create policy "own day: delete" on public.day_items
  for delete using (auth.uid() = user_id);

-- Signed-out requests must fail rather than read as "no plans": the app would
-- take an empty answer to mean everything was deleted on another device.
revoke all on public.day_items from anon;
grant select, insert, update, delete on public.day_items to authenticated;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists day_items_touch on public.day_items;
create trigger day_items_touch
  before update on public.day_items
  for each row execute function public.touch_updated_at();
