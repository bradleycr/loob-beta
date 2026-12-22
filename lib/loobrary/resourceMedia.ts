import * as engine from './engine';
import {
  cleanPhotos,
  generateResourceCoverImage,
  resolveResourcePhotos,
} from '../generatedImages';
import type { Resource } from './types';

type ResourceLike = Pick<Resource, 'id' | 'title' | 'kind' | 'tags' | 'photos'> &
  Partial<Resource>;

/**
 * Resolve 1..5 image URLs for a newly offered resource. Uploads win; otherwise
 * a deterministic Loob cover illustration is generated and stored.
 */
export async function prepareResourcePhotos(
  existing: unknown,
  input: { title: string; kind: Resource['kind']; tags?: string[]; seed?: string }
): Promise<string[]> {
  return resolveResourcePhotos(existing, input);
}

/**
 * Make sure an already-stored resource has at least one image, persisting the
 * generated cover in the graph so every existing Loobrary card has art.
 */
export async function ensureResourcePhotos(resource: ResourceLike): Promise<ResourceLike> {
  const existing = cleanPhotos(resource.photos);
  if (existing.length > 0) {
    return resource.photos && resource.photos.length === existing.length
      ? resource
      : { ...resource, photos: existing };
  }
  if (process.env.NODE_ENV === 'test') {
    return resource;
  }
  try {
    const stored = await generateResourceCoverImage({
      title: resource.title,
      kind: resource.kind,
      tags: resource.tags,
      seed: resource.id,
    });
    const photos = [stored.url];
    try {
      engine.setResourcePhotos(resource.id, photos);
    } catch {
      // A read-only graph view still renders the generated image.
    }
    return { ...resource, photos };
  } catch (error) {
    console.warn('[resourceMedia] could not generate cover:', error instanceof Error ? error.message : error);
    return resource;
  }
}

export async function ensureListedResourcePhotos<T extends ResourceLike>(resources: T[]): Promise<T[]> {
  if (process.env.NODE_ENV === 'test') return resources;
  if (!resources.some((r) => cleanPhotos(r.photos).length === 0)) return resources;
  // Bound concurrency so a cold backfill of the seed shelf does not burst egress.
  const out: T[] = new Array(resources.length);
  const batchSize = 4;
  for (let i = 0; i < resources.length; i += batchSize) {
    const batch = resources.slice(i, i + batchSize);
    const updated = await Promise.all(batch.map((r) => ensureResourcePhotos(r)));
    updated.forEach((r, idx) => {
      out[i + idx] = r as T;
    });
  }
  return out;
}
