-- GameLauncher — private cover thumbnails
-- Objects are `${userId}/${gameId}.webp` (or .jpg/.png).
-- Uploads and signed URLs are handled by Edge Functions using the service role.
-- Authenticated clients may only read their own objects directly; friends'
-- covers are exposed through time-limited signed URLs after an access check.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'covers',
  'covers',
  false,
  524288,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "covers read own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
