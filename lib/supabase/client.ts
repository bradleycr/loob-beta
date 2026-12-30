import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

// Supabase is optional for local development. Uploads go through /api/upload
// (IPFS, Vercel Blob, then local disk), so the app boots without these keys.
// The client is created on first use and throws a clear error only when code
// actually needs Supabase.
function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      'Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local to use Supabase features.'
    );
  }
  return { url, anonKey };
}

let browserClient: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (!browserClient) {
    const { url, anonKey } = supabaseConfig();
    browserClient = createBrowserClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
  }
  return browserClient;
}

export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const client = getClient();
    const value = (client as unknown as Record<PropertyKey, unknown>)[prop];
    return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(client) : value;
  },
});

// Create Supabase admin client with service role key
export const supabaseAdmin = process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL
  ? createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          persistSession: false
        }
      }
    )
  : null;

// Maximum file size in bytes (5MB)
const MAX_FILE_SIZE = 5 * 1024 * 1024;

// Supported image types
const SUPPORTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

// Helper function to validate image file
function validateImageFile(file: File) {
  if (!SUPPORTED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Unsupported file type. Please upload JPEG, PNG, WebP or GIF images.');
  }
  
  if (file.size > MAX_FILE_SIZE) {
    throw new Error('File size exceeds 5MB limit.');
  }
}

// Keep uploads under serverless request-body limits while preserving quality.
async function compressImageIfNeeded(file: File): Promise<File> {
  const SOFT_LIMIT = 3.5 * 1024 * 1024;
  if (file.size <= SOFT_LIMIT || typeof document === 'undefined') return file;
  try {
    if (file.type === 'image/gif') return file;
    const bitmap = await createImageBitmap(file);
    const maxDim = 1800;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#1a141c';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.84)
    );
    if (!blob || blob.size >= file.size) return file;
    const base = file.name.replace(/\.[^.]+$/, '') || 'photo';
    return new File([blob], `${base}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

// Retry function with exponential backoff
async function retry<T>(
  fn: () => Promise<T>,
  retries = 3,
  delay = 1000,
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (retries === 0) throw error;
    await new Promise(resolve => setTimeout(resolve, delay));
    return retry(fn, retries - 1, delay * 2);
  }
}

// Helper function for image uploads
export async function uploadImage(file: File, bucket: string, path: string, userId: string | null) {
  try {
    // Check if user is authenticated using passed userId
    if (!userId || userId.startsWith('anon-')) {
      throw new Error('Please sign in to upload images');
    }

    // Validate file
    validateImageFile(file);
    
    // Uploads go through /api/upload: IPFS (Pinata) when configured, then Vercel Blob,
    // then local disk for development. The response carries the canonical URL and CID.
    const processedFile = await compressImageIfNeeded(file);

    const body = new FormData();
    body.append('file', processedFile, processedFile.name || file.name);
    body.append('bucket', bucket);
    body.append('path', path);
    body.append('userId', userId || '');

    const response = await fetch('/api/upload', { method: 'POST', body });
    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(result?.error || 'Failed to upload image. Please try again.');
    }

    return {
      url: result.url as string,
      path: result.path as string,
      cid: result.cid as string | undefined,
      provider: result.provider as string | undefined,
      size: processedFile.size,
      type: processedFile.type,
      userId: userId,
    };
  } catch (error) {
    console.error('Error uploading image:', error);
    
    // Handle specific error types
    if (error instanceof Error) {
      throw error; // Preserve the original error object
    } else if (typeof error === 'object' && error !== null) {
      // Handle case where error is an object but not an Error instance
      const errorMessage = (error as any).message || JSON.stringify(error);
      throw new Error(errorMessage);
    } else {
      // Handle primitive error values or null/undefined
      throw new Error('Failed to upload image. Please try again.');
    }
  }
}

// POAP functions removed as part of the POAP functionality cleanup 