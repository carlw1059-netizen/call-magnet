-- Socials stage 1: room for the Socials page's own link and buttons,
-- and a Phone/Socials label on taps and forms. Phone rows default to 'phone'.

alter table public.clients add column if not exists bio_slug text;
alter table public.clients add column if not exists bio_buttons jsonb not null default '[]'::jsonb;

-- Same rule as the Phone link: unique among clients that are not cancelled.
create unique index if not exists idx_clients_bio_slug
  on public.clients (bio_slug)
  where bio_slug is not null and account_status <> 'cancelled';

alter table public.link_clicks add column if not exists source text not null default 'phone';
alter table public.middle_man_form_submissions add column if not exists source text not null default 'phone';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'link_clicks_source_check') then
    alter table public.link_clicks add constraint link_clicks_source_check check (source in ('phone', 'socials'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'middle_man_form_submissions_source_check') then
    alter table public.middle_man_form_submissions add constraint middle_man_form_submissions_source_check check (source in ('phone', 'socials'));
  end if;
end $$;

-- Customers can read a business's Socials page: active, Middle Man ON, Socials link set.
-- Same shape as "Public read active middle man clients".
drop policy if exists "Public read active socials clients" on public.clients;
create policy "Public read active socials clients" on public.clients
  for select to anon
  using (middle_man_enabled = true and account_status = 'active' and bio_slug is not null);
