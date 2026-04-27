
UPDATE storage.buckets SET public = false WHERE id = 'checklist-photos';

DROP POLICY IF EXISTS "auth read photos" ON storage.objects;
CREATE POLICY "owner or admin read photos" ON storage.objects FOR SELECT
  TO authenticated USING (
    bucket_id = 'checklist-photos' AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.has_role(auth.uid(),'admin')
    )
  );
