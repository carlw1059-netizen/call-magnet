-- Security fix (15 Dec 2026): the public key (anon) could read every column of live
-- clients (owner email, phone, name, Stripe id...). It may now read only what the
-- customer pages use: Phone page (middleman.js) and Socials page (bio.js), plus the
-- columns the two anon read policies check.
REVOKE SELECT ON public.clients FROM anon;
GRANT SELECT (
  business_name, vertical, account_status,
  middle_man_enabled, middle_man_slug, middle_man_logo_url,
  middle_man_background_url, middle_man_background_type, middle_man_background_poster_url,
  middle_man_buttons, middle_man_show_whats_on,
  bio_enabled, bio_slug, bio_buttons,
  social_enabled,
  social_instagram, social_instagram_color, social_facebook, social_facebook_color,
  social_tiktok, social_tiktok_color, social_youtube, social_youtube_color,
  social_whatsapp, social_whatsapp_color, social_spotify, social_spotify_color,
  social_soundcloud, social_soundcloud_color
) ON public.clients TO anon;
