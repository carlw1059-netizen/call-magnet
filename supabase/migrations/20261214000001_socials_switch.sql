-- Socials page ON/OFF switch (14 Dec 2026).
-- OFF for every business. First time ON: the Socials link (bio_slug) is copied from the
-- Phone link (middle_man_slug) and locked. OFF: link kept, page and recorders stop.
-- Never ON: no Socials link can be made. The database enforces this, not just the admin page.

alter table public.clients add column if not exists bio_enabled boolean not null default false;

create or replace function public.socials_link_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.bio_slug is not null and new.bio_slug is distinct from old.bio_slug then
    raise exception 'The Socials link is locked and cannot be changed';
  end if;
  if old.bio_slug is null and (new.bio_enabled or new.bio_slug is not null) then
    if not new.bio_enabled then
      raise exception 'Turn the Socials page on to make its link';
    end if;
    if new.middle_man_slug is null then
      raise exception 'Set the Phone link first';
    end if;
    new.bio_slug := new.middle_man_slug;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_socials_link_rules on public.clients;
create trigger trg_socials_link_rules
  before update of bio_enabled, bio_slug on public.clients
  for each row execute function public.socials_link_rules();

drop policy if exists "Public read active socials clients" on public.clients;
create policy "Public read active socials clients" on public.clients
  for select to anon
  using (bio_enabled = true and middle_man_enabled = true and account_status = 'active' and bio_slug is not null);
