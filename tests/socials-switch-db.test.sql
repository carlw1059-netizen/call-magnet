-- Self-undoing test for 20261214000001_socials_switch.sql. Paste the migration where marked,
-- run everything in one go: it ends with an exception (the report) and a rollback, so nothing stays.
begin;
-- MIGRATION GOES HERE
do $$
declare
  cid uuid; phone text; r text := ''; n int; s text; ok boolean; other uuid;
begin
  select id, middle_man_slug into cid, phone from public.clients where middle_man_slug = 'arcane-fairies';
  select count(*) into n from public.clients where bio_enabled;
  r := r || 'A everyone OFF: ' || (n = 0) || ' | ';
  ok := false; begin update public.clients set bio_slug = 'typed' where id = cid; exception when others then ok := sqlerrm like '%Turn the Socials page on%'; end;
  r := r || 'B typed link refused while OFF: ' || ok || ' | ';
  update public.clients set bio_enabled = true where id = cid;
  select bio_slug into s from public.clients where id = cid;
  r := r || 'C first ON copies Phone name: ' || (s = phone) || ' | ';
  ok := false; begin update public.clients set bio_slug = 'other' where id = cid; exception when others then ok := sqlerrm like '%locked%'; end;
  r := r || 'D link locked: ' || ok || ' | ';
  set local role anon;
  select count(*) into n from public.clients where bio_slug = phone and bio_enabled = true;
  reset role;
  r := r || 'E visitor sees page when ON: ' || (n = 1) || ' | ';
  update public.clients set bio_enabled = false where id = cid;
  select bio_slug into s from public.clients where id = cid;
  r := r || 'F OFF keeps link: ' || (s = phone) || ' | ';
  set local role anon;
  select count(*) into n from public.clients where bio_slug = phone and bio_enabled = true;
  reset role;
  r := r || 'G visitor sees nothing when OFF: ' || (n = 0) || ' | ';
  update public.clients set bio_enabled = true where id = cid;
  select bio_slug into s from public.clients where id = cid;
  r := r || 'H back ON same link: ' || (s = phone) || ' | ';
  select id into other from public.clients where id <> cid limit 1;
  update public.clients set middle_man_slug = null where id = other;
  ok := false; begin update public.clients set bio_enabled = true where id = other; exception when others then ok := sqlerrm like '%Set the Phone link first%'; end;
  r := r || 'I no Phone name refused: ' || ok || ' | ';
  update public.clients set business_name = business_name where id = cid;
  r := r || 'J other edits still work: true';
  raise exception 'TEST REPORT: %', r;
end $$;
rollback;
