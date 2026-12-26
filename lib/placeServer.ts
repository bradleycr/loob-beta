// Server-side lookup for a shared place link: who may see this place, and what
// may be shown. Lives here so the page, its metadata and the preview image all
// answer the question the same way.

import { getSessionCookie } from './auth';
import { canViewLoobricate, type LoobricateViewer } from './loobrary/publicView';
import { getLoobricate } from './loobrary/loobricates';
import { runWithBlobGraph } from './loobrary/blob-store';
import { LoobError } from './loobrary/types';

export interface ViewablePlace {
  row: Record<string, any>;
  /** True when the visitor has a verified (non-guest) session. */
  signedIn: boolean;
}

/**
 * The place row when this visitor may see it, else null. Null covers both an
 * unknown id and an invite-only place the visitor is not admin or member of,
 * so callers cannot tell them apart. Access is decided by verified account id
 * only (see loobrary/publicView).
 */
export async function resolveViewablePlace(id: string): Promise<ViewablePlace | null> {
  const wanted = String(id || '').trim();
  if (!wanted) return null;

  let viewer: LoobricateViewer | null = null;
  try {
    const session = await getSessionCookie();
    if (session && !session.isAnonymous && session.userId) viewer = { userId: session.userId };
  } catch {
    viewer = null;
  }

  let row: Record<string, any> | null = null;
  try {
    const resolved = await runWithBlobGraph(() => getLoobricate(wanted));
    row = (resolved?.loobricate ?? null) as Record<string, any> | null;
  } catch (error) {
    if (!(error instanceof LoobError && error.status === 404)) throw error;
    row = null;
  }

  if (!row || !canViewLoobricate(row, viewer)) return null;
  return { row, signedIn: viewer !== null };
}
