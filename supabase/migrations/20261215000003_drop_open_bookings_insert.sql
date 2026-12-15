-- Security fix (15 Dec 2026, Carl said yes): this rule let ANYONE (even with no login)
-- add a booking to ANY business (role public, check = true). The dashboard's
-- "Log a Booking" button is covered by the policy "Users insert own bookings".
DROP POLICY IF EXISTS "allow insert for authenticated users" ON public.bookings;
