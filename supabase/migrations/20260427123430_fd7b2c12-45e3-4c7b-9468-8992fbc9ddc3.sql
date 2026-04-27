
-- search_path explícito
ALTER FUNCTION public.touch_updated_at() SET search_path = public;

-- Revoga EXECUTE público das SECURITY DEFINER
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Bucket público: restringe SELECT a usuários autenticados (em vez de listar pra todo mundo)
DROP POLICY IF EXISTS "public read photos" ON storage.objects;
CREATE POLICY "auth read photos" ON storage.objects FOR SELECT
  TO authenticated USING (bucket_id = 'checklist-photos');
