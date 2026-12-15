-- Security fix (15 Dec 2026): the public key (anon) and logged-in users could run
-- get_vault_secret and read every stored secret. Only the master key (service_role)
-- may run it. All 6 edge functions that call it use service_role.
REVOKE EXECUTE ON FUNCTION public.get_vault_secret(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_vault_secret(text) TO service_role;
