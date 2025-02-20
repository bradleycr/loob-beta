-- Enable Row Level Security
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Allow public read access to entry-photos bucket
CREATE POLICY "Allow public read access"
ON storage.objects FOR SELECT
USING (bucket_id = 'entry-photos');

-- Allow public uploads to entry-photos bucket (since auth is handled at app level)
CREATE POLICY "Allow public uploads"
ON storage.objects FOR INSERT
USING (
  bucket_id = 'entry-photos' AND
  (storage.foldername(name))[1] != 'private'
);

-- Allow public updates and deletes (since auth is handled at app level)
CREATE POLICY "Allow public file management"
ON storage.objects FOR ALL
USING (bucket_id = 'entry-photos'); 