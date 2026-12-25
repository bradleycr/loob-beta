// Who may see what on a Loobricate.
//
// The Loobricate endpoints work signed out, so only a Loobricate's admins (and,
// on the single-place route, its members) may see private fields: contact
// email, member ids, admin ids and the legacy admin username. Everyone else
// gets the public view — the same facts the Map draws, plus the street address
// and website the place page shows.

export interface LoobricateViewer {
  userId?: string | null;
  pseudonym?: string | null;
}

type AnyRecord = Record<string, any>;

function viewerKeys(viewer: LoobricateViewer | null | undefined): string[] {
  if (!viewer) return [];
  return [...new Set([viewer.userId, viewer.pseudonym].filter(Boolean).map(String))];
}

function listHasAnyKey(list: unknown, keys: string[]): boolean {
  if (!Array.isArray(list) || keys.length === 0) return false;
  return list.some((value) => keys.includes(String(value)));
}

export function isLoobricateAdmin(row: AnyRecord, viewer?: LoobricateViewer | null): boolean {
  return listHasAnyKey(row?.admins, viewerKeys(viewer));
}

export function isLoobricateMember(row: AnyRecord, viewer?: LoobricateViewer | null): boolean {
  return listHasAnyKey(row?.members, viewerKeys(viewer));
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

/** The fields anyone — signed in or not — may read. */
export function loobricatePublicView(row: AnyRecord): AnyRecord {
  const id = String(row?._id ?? row?.id ?? '');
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
    unclaimed: isUnclaimed(row),
  };
}
