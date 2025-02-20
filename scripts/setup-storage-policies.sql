-- Enable Row Level Security
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Allow public read access to entry-photos bucket
CREATE POLICY "Allow public read access"
ON storage.objects FOR SELECT
USING (bucket_id = 'entry-photos');

-- Allow authenticated users to upload to entry-photos bucket
CREATE POLICY "Allow authenticated uploads"
ON storage.objects FOR INSERT
TO authenticated
USING (
  bucket_id = 'entry-photos' AND
  (storage.foldername(name))[1] != 'private'
);

-- Allow owners to update and delete their own files
CREATE POLICY "Allow owners to update and delete"
ON storage.objects FOR ALL
TO authenticated
USING (
  bucket_id = 'entry-photos' AND
  auth.uid() = owner
); 