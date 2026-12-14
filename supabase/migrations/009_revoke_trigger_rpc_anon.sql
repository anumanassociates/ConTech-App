-- 009_revoke_trigger_rpc_anon.sql
-- Trigger functions run under table trigger context and must not be directly
-- invocable via PostgREST RPC endpoints by anon or authenticated clients.

REVOKE ALL ON FUNCTION public.assign_next_rfi_number() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.assign_next_cube_id() FROM PUBLIC, anon, authenticated;
