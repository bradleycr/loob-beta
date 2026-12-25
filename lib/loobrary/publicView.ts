// Who may see what on a Loobricate.
//
// The Loobricate endpoints work signed out, so only a Loobricate's admins (and,
// on the single-place route, its members) may see private fields: contact
// email, member ids, admin ids and the legacy admin username. Everyone else
// gets the public view — the same facts the Map draws, plus the street address
// and website the place page shows.
//
// Access is decided by the verified account id ONLY. A display name is chosen
// by the account owner and can be changed at any time, so it is never proof of
// anything: rows that list names (legacy data) match nobody until an operator
// rewrites them to account ids.

export interface LoobricateViewer {
  /** Verified account id from the server session. Nothing else identifies a person. */
  userId?: string | null;
}

type AnyRecord = Record<string, any>;

function viewerKeys(viewer: LoobricateViewer | null | undefined): string[] {
  const id = viewer?.userId;
  if (id === null || id === undefined) return [];
  const key = String(id).trim();
  return key ? [key] : [];
}

function listHasAnyKey(list: unknown, keys: string[]): boolean {
  if (!Array.isArray(list) || keys.length === 0) return false;
  return list.some((value) => keys.includes(String(value)));
}

export function isLoobricateAdmin(row: AnyRecord | null | undefined, viewer?: LoobricateViewer | null): boolean {
  return listHasAnyKey(row?.admins, viewerKeys(viewer));
}

export function isLoobricateMember(row: AnyRecord | null | undefined, viewer?: LoobricateViewer | null): boolean {
  return listHasAnyKey(row?.members, viewerKeys(viewer));
}

/** Invite-only places are visible only to their admins and members. */
export function isInviteOnly(row: AnyRecord | null | undefined): boolean {
  return row?.joinPolicy === 'invite';
}

/**
 * May this viewer see the place at all? Open places are public; invite-only
 * places are visible only to their admins and members (by account id).
 */
export function canViewLoobricate(row: AnyRecord | null | undefined, viewer?: LoobricateViewer | null): boolean {
  if (!isInviteOnly(row)) return true;
  return isLoobricateAdmin(row, viewer) || isLoobricateMember(row, viewer);
}

/** A place Loob added itself (curated), not one a person created. */
export function isAddedByLoob(row: AnyRecord): boolean {
  return row?.addedBy === 'loob';
}

/** Loob-added and still without an admin: nobody has taken the page over yet. */
export function isUnclaimed(row: AnyRecord): boolean {
  if (!isAddedByLoob(row)) return false;
  return !(Array.isArray(row?.admins) && row.admins.length > 0);
}

export function formatLoobricateAddress(row: AnyRecord): string {
  const place = String(row?.addressLine1 || '').trim();
  if (!place) return '';
  const city = String(row?.city || 'Berlin').trim();
  return place.toLowerCase().includes(city.toLowerCase()) ? place : `${place}, ${city}`;
}

function coordinates(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * How many people are in this place. Count only: the public view never carries
 * member or admin ids (or the legacy names some rows still hold).
 */
export function countLoobricatePeople(row: AnyRecord): number {
  const keys = new Set<string>();
  for (const list of [row?.members, row?.admins]) {
    if (!Array.isArray(list)) continue;
    for (const value of list) {
      const key = String(value ?? '').trim();
      if (key) keys.add(key);
    }
  }
  return keys.size;
}

/**
 * The fields anyone — signed in or not — may read. Pass the verified viewer to
 * add `viewerIsMember`, a boolean about that one person only (so a place can
 * say "You're in" without ever naming anyone).
 */
export function loobricatePublicView(row: AnyRecord, viewer?: LoobricateViewer | null): AnyRecord {
  const id = String(row?._id ?? row?.id ?? '');
  const communityId = row?.communityId ?? row?.community?.id;
  return {
    id,
    name: row?.name || 'Unnamed Loobricate',
    description: row?.description || '',
    address: formatLoobricateAddress(row),
    addressLine1: row?.addressLine1 || '',
    city: row?.city || '',
    tags: row?.tags || [],
    type: row?.type || 'community',
    joinPolicy: row?.joinPolicy === 'invite' ? 'invite' : 'open',
    location: row?.location,
    latitude: coordinates(row?.latitude),
    longitude: coordinates(row?.longitude),
    ...(row?.website ? { website: String(row.website) } : {}),
    ...(communityId ? { communityId: String(communityId) } : {}),
    memberCount: countLoobricatePeople(row),
    ...(viewer
      ? { viewerIsMember: isLoobricateAdmin(row, viewer) || isLoobricateMember(row, viewer) }
      : {}),
    unclaimed: isUnclaimed(row),
    dataType: 'loobricate',
    profilePhoto: row?.profilePhoto,
    profilePhotoPath: row?.profilePhotoPath,
    coverPhoto: row?.coverPhoto,
    coverPhotoPath: row?.coverPhotoPath,
    isLoobricate: true,
  };
}

/** The admin (or, on the single-place route, member) view: the row plus Loob-derived flags. */
export function loobricatePrivateView(row: AnyRecord): AnyRecord {
  const id = String(row?._id ?? row?.id ?? '');
  return {
    ...row,
    id,
    _id: id,
    memberCount: countLoobricatePeople(row),
    unclaimed: isUnclaimed(row),
  };
}
