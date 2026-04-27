-- Substituir pol\u00edticas excessivamente permissivas em routes
DROP POLICY IF EXISTS "auth insert routes" ON public.routes;
DROP POLICY IF EXISTS "auth update routes" ON public.routes;

CREATE POLICY "auth insert learned routes" ON public.routes FOR INSERT TO authenticated
  WITH CHECK (learned = true);
CREATE POLICY "auth update learned routes" ON public.routes FOR UPDATE TO authenticated
  USING (learned = true OR has_role(auth.uid(), 'admin'))
  WITH CHECK (learned = true OR has_role(auth.uid(), 'admin'));

-- Revogar execu\u00e7\u00e3o p\u00fablica das fun\u00e7\u00f5es security definer
REVOKE EXECUTE ON FUNCTION public.trip_token_matches(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;