-- Socials stage 1 database test. Run with the Supabase SQL tool.
-- It ALWAYS ends with an error on purpose, so nothing it does is ever kept.
-- Old database: run this file alone -> checks fail (columns missing).
-- New database: run "begin; <migration file>; <this file>; rollback;" -> all checks pass, then undone.
do $$
declare
  r text := '';
  ok boolean;
  n bigint; m bigint;
  arcane uuid; other uuid; cancelled uuid;
  phone_before text; phone_after text;
begin
  select id into arcane from clients where middle_man_slug = 'arcane-fairies';
  select id into other from clients where account_status <> 'cancelled' and id <> arcane limit 1;
  select id into cancelled from clients where account_status = 'cancelled' limit 1;
  -- 0. What the Phone page reads for arcane-fairies. The fingerprint must be the same on old and new.
  set local role anon;
  select md5(row(business_name, middle_man_logo_url, middle_man_background_url, middle_man_background_type,
    middle_man_promo_text, middle_man_buttons, social_enabled)::text) into phone_before
    from clients where middle_man_slug = 'arcane-fairies' and account_status = 'active';
  reset role;
  r := r || E'\nINFO 0 Phone page fingerprint for arcane-fairies: ' || coalesce(phone_before, 'NOT FOUND');

  -- 1-2. Every old tap and form row is labelled phone
  begin
    execute 'select count(*), count(*) filter (where source = ''phone'') from link_clicks' into n, m;
    r := r || format(E'\n%s 1 old taps all phone (%s of %s)', case when n = m then 'PASS' else 'FAIL' end, m, n);
  exception when others then r := r || E'\nFAIL 1 old taps all phone: ' || sqlerrm; end;
  begin
    execute 'select count(*), count(*) filter (where source = ''phone'') from middle_man_form_submissions' into n, m;
    r := r || format(E'\n%s 2 old forms all phone (%s of %s)', case when n = m then 'PASS' else 'FAIL' end, m, n);
  exception when others then r := r || E'\nFAIL 2 old forms all phone: ' || sqlerrm; end;

  -- 3. A new row with no label gets phone
  begin
    execute 'insert into link_clicks (client_id, clicked_at, intent) values ($1, now(), ''zz-test'') returning source' into phone_after using arcane;
    r := r || format(E'\n%s 3 new tap with no label = %s', case when phone_after = 'phone' then 'PASS' else 'FAIL' end, phone_after);
  exception when others then r := r || E'\nFAIL 3 new tap default: ' || sqlerrm; end;

  -- 4. A wrong label is refused
  begin
    execute 'insert into link_clicks (client_id, clicked_at, intent, source) values ($1, now(), ''zz-test'', ''other'')' using arcane;
    r := r || E'\nFAIL 4 label "other" was accepted';
  exception
    when check_violation then r := r || E'\nPASS 4 label "other" refused';
    when others then r := r || E'\nFAIL 4 wrong label: ' || sqlerrm; end;
  begin
    execute 'insert into middle_man_form_submissions (client_id, form_type, caller_name, caller_phone, source) values ($1, ''something_else'', ''zz-test'', ''+61400000000'', ''other'')' using arcane;
    r := r || E'\nFAIL 4b form label "other" was accepted';
  exception
    when check_violation then r := r || E'\nPASS 4b form label "other" refused';
    when others then r := r || E'\nFAIL 4b form wrong label: ' || sqlerrm; end;

  -- 5. Two active clients cannot share a Socials link
  begin
    execute 'update clients set bio_slug = ''zz-test'' where id = $1' using arcane;
    execute 'update clients set bio_slug = ''zz-test'' where id = $1' using other;
    r := r || E'\nFAIL 5 two active clients share a Socials link';
  exception
    when unique_violation then r := r || E'\nPASS 5 two active clients cannot share a Socials link';
    when others then r := r || E'\nFAIL 5 shared link: ' || sqlerrm; end;

  -- 6. A cancelled client's Socials link can be reused
  if cancelled is null then
    r := r || E'\nSKIP 6 no cancelled client to test with';
  else
    begin
      execute 'update clients set bio_slug = ''zz-test'' where id = $1' using arcane;
      execute 'update clients set bio_slug = ''zz-test'' where id = $1' using cancelled;
      r := r || E'\nPASS 6 cancelled client can reuse a Socials link';
    exception when others then r := r || E'\nFAIL 6 cancelled reuse: ' || sqlerrm; end;
  end if;

  -- 7-9. What a customer (anon) can read
  begin
    execute 'update clients set bio_slug = ''zz-test'', bio_buttons = ''[{"id":"zz"}]'', middle_man_slug = null where id = $1' using arcane;
    set local role anon;
    execute 'select count(*) from clients where bio_slug = ''zz-test'' and bio_buttons @> ''[{"id":"zz"}]''' into n;
    reset role;
    r := r || format(E'\n%s 7 customer can read Socials buttons of an active ON client (%s row)', case when n = 1 then 'PASS' else 'FAIL' end, n);
    execute 'update clients set middle_man_enabled = false where id = $1' using arcane;
    set local role anon;
    execute 'select count(*) from clients where bio_slug = ''zz-test''' into n;
    reset role;
    r := r || format(E'\n%s 8 customer cannot read an OFF client (%s rows)', case when n = 0 then 'PASS' else 'FAIL' end, n);
    execute 'update clients set middle_man_enabled = true, account_status = ''cancelled'' where id = $1' using arcane;
    set local role anon;
    execute 'select count(*) from clients where bio_slug = ''zz-test''' into n;
    reset role;
    r := r || format(E'\n%s 8b customer cannot read a cancelled client (%s rows)', case when n = 0 then 'PASS' else 'FAIL' end, n);
  exception when others then reset role; r := r || E'\nFAIL 7-8 customer read: ' || sqlerrm; end;

  raise exception 'TEST REPORT (all undone):%', r;
end $$;
