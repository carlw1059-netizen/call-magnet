-- Remove the unused promo text (14 Dec 2026, Carl's request). Stage 2 of 2.
-- Stage 1 (main 56e4c2a + upload-middle-man-background v295) already stopped every page and function
-- from reading or writing it. Before this ran: 0 of 9 clients had promo text, nothing in the database
-- depended on the column, and no request asked for it after stage 1 went live.
-- Cannot be undone, but no information is lost (the column was empty).
alter table public.clients drop constraint if exists clients_middle_man_promo_text_check;
alter table public.clients drop column if exists middle_man_promo_text;
