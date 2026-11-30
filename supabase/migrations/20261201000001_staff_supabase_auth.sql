ALTER TABLE public.staff DROP COLUMN IF EXISTS password_hash;

ALTER TABLE public.staff
  ADD CONSTRAINT staff_id_fkey
  FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.staff
  DROP CONSTRAINT IF EXISTS staff_email_key;

ALTER TABLE public.staff
  ADD CONSTRAINT staff_email_client_unique UNIQUE (email, client_id);

DROP POLICY IF EXISTS "staff_read_own" ON public.staff;

CREATE POLICY "staff_read_own" ON public.staff
  FOR SELECT
  USING (auth.uid() = id);
