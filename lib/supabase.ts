import { createClient } from '@supabase/supabase-js';

if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
  throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL environment variable');
}
if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
  throw new Error('Missing NEXT_PUBLIC_SUPABASE_ANON_KEY environment variable');
}

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: false
    },
    global: {
      fetch: fetch as unknown as typeof globalThis.fetch
    }
  }
);

export interface DatasetImage {
  id: string;
  filename: string;
  url: string;
  label_data: any;
  created_at: string;
}

export interface DatasetLabel {
  id: string;
  image_id: string;
  data: any;
  created_at: string;
}

export async function uploadDataset(
  images: File[],
  labels: { [key: string]: any }
): Promise<{ success: boolean; message: string }> {
  try {
    for (const image of images) {
      // Upload image to Supabase Storage
      const { data: imageData, error: imageError } = await supabase.storage
        .from('dataset-images')
        .upload(`images/${image.name}`, image);

      if (imageError) throw imageError;

      // Get the public URL for the uploaded image
      const { data: { publicUrl } } = supabase.storage
        .from('dataset-images')
        .getPublicUrl(`images/${image.name}`);

      // Create dataset entry in the database
      const { error: dbError } = await supabase
        .from('dataset')
        .insert({
          filename: image.name,
          url: publicUrl,
          label_data: labels[image.name.replace('.jpg', '.txt')] || null
        });

      if (dbError) throw dbError;
    }

    return { success: true, message: 'Dataset uploaded successfully' };
  } catch (error) {
    console.error('Error uploading dataset:', error);
    return { success: false, message: error.message };
  }
}

export async function getDataset(): Promise<DatasetImage[]> {
  const { data, error } = await supabase
    .from('dataset')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data;
}

export async function deleteDatasetImage(id: string): Promise<void> {
  const { data: image } = await supabase
    .from('dataset')
    .select('filename')
    .eq('id', id)
    .single();

  if (image) {
    // Delete from storage
    await supabase.storage
      .from('dataset-images')
      .remove([`images/${image.filename}`]);

    // Delete from database
    await supabase
      .from('dataset')
      .delete()
      .eq('id', id);
  }
}

export async function updateDatasetLabel(
  imageId: string,
  labelData: any
): Promise<void> {
  const { error } = await supabase
    .from('dataset')
    .update({ label_data: labelData })
    .eq('id', imageId);

  if (error) throw error;
}

// Test connection
export const testConnection = async () => {
  try {
    const { data, error } = await supabase
      .from('dataset')
      .select('*')
      .limit(1)
    
    if (error) throw error
    return { success: true, message: 'Connected to Supabase successfully' }
  } catch (error) {
    console.error('Supabase connection test failed:', error)
    return { 
      success: false, 
      message: 'Failed to connect to Supabase',
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

// POAP Interfaces
export interface POAPEvent {
  id: string;
  poap_id: string;
  name: string;
  description?: string;
  start_date: string;
  end_date: string;
  image_url?: string;
  secret?: string;
  created_at: string;
  updated_at: string;
}

export interface POAPMintLink {
  id: string;
  event_id: string;
  mint_link: string;
  qr_hash?: string;
  claimed: boolean;
  claimed_at?: string;
  claimed_by?: string;
  image_url?: string;
  created_at: string;
  updated_at: string;
}

export interface POAPClaim {
  id: string;
  claim_id: string;
  event_id: string;
  mint_link: string;
  mint_link_id: string;
  image_url?: string;
  claimed: boolean;
  claimed_at?: string;
  claimed_by?: string;
  created_at: string;
  updated_at: string;
}

// POAP Functions
export async function createPOAPEvent(eventData: Omit<POAPEvent, 'id' | 'created_at' | 'updated_at'>): Promise<POAPEvent> {
  const { data, error } = await supabase
    .from('poap_events')
    .insert(eventData)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function getPOAPEvent(eventId: string): Promise<POAPEvent | null> {
  const { data, error } = await supabase
    .from('poap_events')
    .select('*')
    .eq('id', eventId)
    .single();

  if (error && error.code !== 'PGRST116') throw error; // PGRST116 is "not found"
  return data;
}

export async function getPOAPEventByPOAPId(poapId: string): Promise<POAPEvent | null> {
  const { data, error } = await supabase
    .from('poap_events')
    .select('*')
    .eq('poap_id', poapId)
    .single();

  if (error && error.code !== 'PGRST116') throw error;
  return data;
}

export async function createPOAPMintLink(mintLinkData: Omit<POAPMintLink, 'id' | 'created_at' | 'updated_at'>): Promise<POAPMintLink> {
  const { data, error } = await supabase
    .from('poap_mint_links')
    .insert(mintLinkData)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function getPOAPMintLink(mintLinkId: string): Promise<POAPMintLink | null> {
  const { data, error } = await supabase
    .from('poap_mint_links')
    .select('*')
    .eq('id', mintLinkId)
    .single();

  if (error && error.code !== 'PGRST116') throw error;
  return data;
}

export async function getPOAPMintLinkByLink(mintLink: string): Promise<POAPMintLink | null> {
  const { data, error } = await supabase
    .from('poap_mint_links')
    .select('*')
    .eq('mint_link', mintLink)
    .single();

  if (error && error.code !== 'PGRST116') throw error;
  return data;
}

export async function updatePOAPMintLink(mintLinkId: string, updateData: Partial<POAPMintLink>): Promise<POAPMintLink> {
  const { data, error } = await supabase
    .from('poap_mint_links')
    .update(updateData)
    .eq('id', mintLinkId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function createPOAPClaim(claimData: Omit<POAPClaim, 'id' | 'created_at' | 'updated_at'>): Promise<POAPClaim> {
  const { data, error } = await supabase
    .from('poap_claims')
    .insert(claimData)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function getPOAPClaim(claimId: string): Promise<POAPClaim | null> {
  const { data, error } = await supabase
    .from('poap_claims')
    .select('*')
    .eq('claim_id', claimId)
    .single();

  if (error && error.code !== 'PGRST116') throw error;
  return data;
}

export async function updatePOAPClaim(claimId: string, updateData: Partial<POAPClaim>): Promise<POAPClaim> {
  const { data, error } = await supabase
    .from('poap_claims')
    .update(updateData)
    .eq('claim_id', claimId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function uploadPOAPGif(file: File, filename: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from('poap-gifs')
    .upload(`gifs/${filename}`, file, {
      cacheControl: '3600',
      upsert: true
    });

  if (error) throw error;

  const { data: { publicUrl } } = supabase.storage
    .from('poap-gifs')
    .getPublicUrl(`gifs/${filename}`);

  return publicUrl;
}

export async function deletePOAPGif(filename: string): Promise<void> {
  const { error } = await supabase.storage
    .from('poap-gifs')
    .remove([`gifs/${filename}`]);

  if (error) throw error;
} 