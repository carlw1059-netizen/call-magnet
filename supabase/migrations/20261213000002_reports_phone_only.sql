-- Socials stage 5 (13 Dec 2026): the monthly report's tap rate and area benchmark
-- compare texts sent to Phone page taps. Socials page taps (source = 'socials')
-- have no text behind them, so they are left out here. Only change: one "where".
create or replace view public.v_tap_rate with (security_invoker = on) as
 WITH monthly_sms AS (
         SELECT sms_events.client_id,
            (date_trunc('month'::text, (sms_events.received_at AT TIME ZONE 'Australia/Melbourne'::text)))::date AS month,
            count(*) AS sms_count
           FROM sms_events
          GROUP BY sms_events.client_id, ((date_trunc('month'::text, (sms_events.received_at AT TIME ZONE 'Australia/Melbourne'::text)))::date)
        ), monthly_clicks AS (
         SELECT link_clicks.client_id,
            (date_trunc('month'::text, (link_clicks.created_at AT TIME ZONE 'Australia/Melbourne'::text)))::date AS month,
            count(*) AS click_count
           FROM link_clicks
          WHERE link_clicks.source = 'phone'
          GROUP BY link_clicks.client_id, ((date_trunc('month'::text, (link_clicks.created_at AT TIME ZONE 'Australia/Melbourne'::text)))::date)
        )
 SELECT s.client_id,
    s.month,
    s.sms_count,
    COALESCE(c.click_count, (0)::bigint) AS click_count,
    round(((100.0 * (COALESCE(c.click_count, (0)::bigint))::numeric) / (s.sms_count)::numeric), 2) AS tap_rate_pct
   FROM (monthly_sms s
     LEFT JOIN monthly_clicks c USING (client_id, month));

create or replace view public.v_suburb_benchmarks as
 WITH sms_per_client AS (
         SELECT sms_events.client_id,
            count(*) AS sms_count
           FROM sms_events
          WHERE (sms_events.received_at >= (now() - '90 days'::interval))
          GROUP BY sms_events.client_id
        ), clicks_per_client AS (
         SELECT link_clicks.client_id,
            count(*) AS click_count
           FROM link_clicks
          WHERE (link_clicks.created_at >= (now() - '90 days'::interval)) AND link_clicks.source = 'phone'
          GROUP BY link_clicks.client_id
        ), bookings_per_client AS (
         SELECT bookings.client_id,
            count(*) AS booking_count
           FROM bookings
          WHERE (bookings.booked_at >= (now() - '90 days'::interval))
          GROUP BY bookings.client_id
        ), per_client AS (
         SELECT c.id AS client_id,
            c.suburb,
            c.industry,
            COALESCE(s.sms_count, (0)::bigint) AS sms_count,
            COALESCE(cl.click_count, (0)::bigint) AS click_count,
            COALESCE(b.booking_count, (0)::bigint) AS booking_count
           FROM (((clients c
             LEFT JOIN sms_per_client s ON ((s.client_id = c.id)))
             LEFT JOIN clicks_per_client cl ON ((cl.client_id = c.id)))
             LEFT JOIN bookings_per_client b ON ((b.client_id = c.id)))
          WHERE ((c.suburb IS NOT NULL) AND (c.industry IS NOT NULL) AND (COALESCE(s.sms_count, (0)::bigint) > 0))
        )
 SELECT suburb,
    industry,
    count(*) AS cohort_size,
    round((percentile_cont((0.5)::double precision) WITHIN GROUP (ORDER BY ((((100.0 * (click_count)::numeric) / (sms_count)::numeric))::double precision)))::numeric, 2) AS median_tap_rate_pct,
    round((percentile_cont((0.5)::double precision) WITHIN GROUP (ORDER BY ((((100.0 * (booking_count)::numeric) / (sms_count)::numeric))::double precision)))::numeric, 2) AS median_bookings_per_100_calls
   FROM per_client
  GROUP BY suburb, industry
 HAVING (count(*) >= 5);
