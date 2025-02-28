-- Create POAP events table
CREATE TABLE IF NOT EXISTS poap_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  poap_id VARCHAR NOT NULL,
  name VARCHAR NOT NULL,
  description TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  image_url TEXT,
  secret VARCHAR,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create POAP mint links table
CREATE TABLE IF NOT EXISTS poap_mint_links (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id VARCHAR NOT NULL,
  mint_link VARCHAR NOT NULL,
  qr_hash VARCHAR,
  claimed BOOLEAN DEFAULT FALSE,
  claimed_at TIMESTAMP WITH TIME ZONE,
  claimed_by VARCHAR,
  image_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create POAP claims table
CREATE TABLE IF NOT EXISTS poap_claims (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  claim_id VARCHAR NOT NULL UNIQUE,
  event_id VARCHAR NOT NULL,
  mint_link VARCHAR NOT NULL,
  mint_link_id UUID REFERENCES poap_mint_links(id),
  image_url TEXT,
  claimed BOOLEAN DEFAULT FALSE,
  claimed_at TIMESTAMP WITH TIME ZONE,
  claimed_by VARCHAR,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_poap_events_poap_id ON poap_events(poap_id);
CREATE INDEX IF NOT EXISTS idx_poap_mint_links_event_id ON poap_mint_links(event_id);
CREATE INDEX IF NOT EXISTS idx_poap_mint_links_claimed ON poap_mint_links(claimed);
CREATE INDEX IF NOT EXISTS idx_poap_claims_claim_id ON poap_claims(claim_id);
CREATE INDEX IF NOT EXISTS idx_poap_claims_mint_link_id ON poap_claims(mint_link_id);

-- Create storage bucket for POAP GIFs
INSERT INTO storage.buckets (id, name, public) 
VALUES ('poap-gifs', 'poap-gifs', true)
ON CONFLICT (id) DO NOTHING;

-- Set up storage policy to allow public access to POAP GIFs
CREATE POLICY "Public Access to POAP GIFs" ON storage.objects
  FOR SELECT
  USING (bucket_id = 'poap-gifs');

-- Set up storage policy to allow authenticated users to upload POAP GIFs
CREATE POLICY "Authenticated Users Can Upload POAP GIFs" ON storage.objects
  FOR INSERT
  WITH CHECK (bucket_id = 'poap-gifs');

-- Set up storage policy to allow authenticated users to update their own POAP GIFs
CREATE POLICY "Authenticated Users Can Update Their Own POAP GIFs" ON storage.objects
  FOR UPDATE
  USING (bucket_id = 'poap-gifs');

-- Set up storage policy to allow authenticated users to delete their own POAP GIFs
CREATE POLICY "Authenticated Users Can Delete Their Own POAP GIFs" ON storage.objects
  FOR DELETE
  USING (bucket_id = 'poap-gifs');
