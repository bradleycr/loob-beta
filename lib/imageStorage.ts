import crypto from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES_PER_ITEM = 5;
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export interface StoredImage {
  url: string;
  path: string;
  cid?: string;
  provider: 'ipfs' | 'blob' | 'local' | 'inline';
  size: number;
  contentType: string;
}

interface StoreImageInput {
  bytes: Uint8Array;
  contentType: string;
  filename?: string;
  prefix?: string;
  /** Generated Loob illustrations are SVG; user uploads never allow SVG. */
  allowSvg?: boolean;
}

const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

const safeSegment = (value: string, fallback: string) => {
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
  return cleaned || fallback;
};

function ipfsGatewayUrl(cid: string): string {
  const custom = process.env.IPFS_GATEWAY?.trim();
  if (custom) return `${custom.replace(/\/$/, '')}/${cid}`;
  const pinataGateway = process.env.PINATA_GATEWAY?.trim();
  if (pinataGateway) {
    const base = pinataGateway.startsWith('http')
      ? pinataGateway.replace(/\/$/, '')
      : `https://${pinataGateway.replace(/\/$/, '')}`;
    return `${base}/ipfs/${cid}`;
  }
  return `https://gateway.pinata.cloud/ipfs/${cid}`;
}

/**
 * Uploads to a free IPFS pinner (Pinata) when PINATA_JWT is configured.
 * Falls back to Vercel Blob (persistent in production) and then local disk for
 * development. Every layer is content-addressed by SHA-256 so a retry or a
 * re-upload of the same SVG never creates a second copy under a new name.
 */
export async function storeImage(input: StoreImageInput): Promise<StoredImage> {
  const contentType = (input.contentType || '').toLowerCase().split(';')[0].trim();
  const bytes = Buffer.from(input.bytes);
  const size = bytes.byteLength;
  if (size === 0) throw new Error('Image is empty');
  if (size > MAX_IMAGE_BYTES) throw new Error('File size exceeds the 5MB limit.');
  if (!ALLOWED_IMAGE_TYPES.includes(contentType) && !(input.allowSvg && contentType === 'image/svg+xml')) {
    throw new Error('Unsupported file type. Use JPEG, PNG, WebP or GIF.');
  }

  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  const ext = EXT_BY_TYPE[contentType] || 'bin';
  const prefix = safeSegment(input.prefix || 'misc', 'misc');
  const fileBase = safeSegment(
    (input.filename || 'image').replace(/\.[^.]+$/, ''),
    'image'
  ).slice(0, 40);
  const contentName = `${digest.slice(0, 24)}-${fileBase}.${ext}`;

  const pinataJwt = process.env.PINATA_JWT?.trim();
  if (pinataJwt) {
    try {
      const form = new FormData();
      form.append(
        'file',
        new Blob([bytes], { type: contentType }),
        input.filename || `${digest.slice(0, 16)}.${ext}`
      );
      form.append('network', 'public');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 25000);
      let response: Response;
      try {
        response = await fetch('https://uploads.pinata.cloud/v3/files', {
          method: 'POST',
          headers: { Authorization: `Bearer ${pinataJwt}` },
          body: form,
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }
      const payload: any = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(`Pinata upload failed: ${response.status}`);
      }
      const cid: string =
        payload?.data?.cid || payload?.cid || payload?.IpfsHash || '';
      if (!cid) throw new Error('Pinata response did not include a CID');
      return {
        url: ipfsGatewayUrl(cid),
        path: cid,
        cid,
        provider: 'ipfs',
        size,
        contentType,
      };
    } catch (error) {
      console.warn('[imageStorage] IPFS upload failed, using fallback:', error instanceof Error ? error.message : error);
    }
  }

  const blobToken = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (blobToken) {
    try {
      const { put } = await import('@vercel/blob');
      const key = `loob-images/${prefix}/${contentName}`;
      const blob = await put(key, bytes, {
        access: 'private',
        contentType,
        token: blobToken,
        addRandomSuffix: false,
        allowOverwrite: true,
      });
      // The project's existing Blob store is private; serve media through
      // /api/images/... so browsers get a stable public URL.
      const encoded = blob.pathname.split('/').map(encodeURIComponent).join('/');
      return {
        url: `/api/images/${encoded}`,
        path: blob.pathname,
        provider: 'blob',
        size,
        contentType,
      };
    } catch (error) {
      console.warn('[imageStorage] Vercel Blob upload failed, using local fallback:', error instanceof Error ? error.message : error);
    }
  }

  const uploadRoot = path.join(process.cwd(), 'data', 'uploads');
  const rel = `loob-images/${prefix}/${contentName}`;
  const dest = path.join(uploadRoot, 'loob-images', prefix, contentName);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, bytes);
  return {
    url: `/api/uploads/${rel}`,
    path: rel,
    provider: 'local',
    size,
    contentType,
  };
}
