-- Styles per business (Carl, 21 Dec 2026): ON = this business's owner gets the style menu in the app.
-- OFF for every business to start, so nobody sees a change until Carl picks one.
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS styles_on boolean NOT NULL DEFAULT false;
