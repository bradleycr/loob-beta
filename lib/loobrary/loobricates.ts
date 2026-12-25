// Loobricates ↔ Loobrary graph bridge
//
// A Loobricate is the app-store row (collection `usersandloobricates`,
// dataType `loobricate`). Its Loobrary counterpart is a community node in the
// graph. Every headless surface (REST + MCP) goes through this module so a
// Loobricate created or joined headlessly is immediately visible in the app's
// Loobrary tab, and vice versa.

import * as engine from './engine';
import { LoobError, type Agent, type Community, type Resource, type ResourceKind } from './types';
import { ensureLoobricateProfileFields, isPersistableImageUrl } from '../generatedImages';
import { prepareResourcePhotos } from './resourceMedia';

const COLLECTION = 'usersandloobricates';

type AnyRecord = Record<string, any>;

export interface LoobricateLocationInput {
  label?: string;
  address?: string;
  lat?: number;
  lng?: number;
  latitude?: number;
  longitude?: number;
}

export interface CreateLoobricateInput {
  name: string;
  description?: string;
  /** Fixed document id for code-shipped places. Omit to let the store generate one. */
  id?: string;
  ownerId?: string;
  ownerName?: string;
  creatorPseudonym?: string;
  agentId?: string;
  agentName?: string;
  location?: string | LoobricateLocationInput;
  latitude?: number;
  longitude?: number;
  addressLine1?: string;
  city?: string;
  adminUsername?: string;
  adminPassword?: string;
  tags?: string[];
  profilePhoto?: string;
  profilePhotoPath?: string;
  type?: 'community' | 'venue' | 'gear' | 'talent';
  joinPolicy?: 'open' | 'invite';
  website?: string;
  /** Set to 'loob' for places the app itself adds (curated), never for user-created ones. */
  addedBy?: string;
}

export interface JoinLoobricateInput {
  loobricateId: string;
  agentId?: string;
  ownerId?: string;
  name?: string;
}

export interface AddResourceInput extends JoinLoobricateInput {
  kind: ResourceKind;
  title: string;
  description?: string;
  category?: string;
  tags?: string[];
  location?: { label?: string; lat?: number; lng?: number };
  availability?: 'available' | 'on_request' | 'unavailable';
  lendingTerms?: { free?: boolean; deposit?: number; notes?: string };
  photos?: string[];
  houseGear?: boolean;
}

async function getCollection(): Promise<any> {
  // Lazy import so this module also runs under the standalone MCP server.
  const { getDb } = await import('../db/index');
  const db = getDb() as any;
  return db.collection(COLLECTION);
}

function normalizeLocation(input: CreateLoobricateInput): {
  label?: string;
  address?: string;
  lat?: number;
  lng?: number;
} {
  const raw = input.location;
  let label: string | undefined;
  let address: string | undefined;
  let lat = typeof input.latitude === 'number' ? input.latitude : undefined;
  let lng = typeof input.longitude === 'number' ? input.longitude : undefined;
  if (typeof raw === 'string') {
    label = raw.trim() || undefined;
    address = label;
  } else if (raw && typeof raw === 'object') {
    label = (raw.label || raw.address || '').trim() || undefined;
    address = (raw.address || raw.label || '').trim() || undefined;
    if (lat === undefined && typeof raw.latitude === 'number') lat = raw.latitude;
    if (lat === undefined && typeof raw.lat === 'number') lat = raw.lat;
    if (lng === undefined && typeof raw.longitude === 'number') lng = raw.longitude;
    if (lng === undefined && typeof raw.lng === 'number') lng = raw.lng;
  }
  if (!label) label = (input.addressLine1 || input.city || '').trim() || undefined;
  if (!address) address = (input.addressLine1 || '').trim() || label;
  return { label, address, lat, lng };
}

function communityLocation(loc: { label?: string; address?: string; lat?: number; lng?: number }) {
  if (!loc.label && loc.lat === undefined && loc.lng === undefined) return undefined;
  return {
    ...(loc.label || loc.address ? { label: loc.label || loc.address } : {}),
    ...(typeof loc.lat === 'number' ? { lat: loc.lat } : {}),
    ...(typeof loc.lng === 'number' ? { lng: loc.lng } : {}),
  };
}

function locationFromRow(row: AnyRecord): ReturnType<typeof communityLocation> {
  const raw = row?.location;
  if (raw && typeof raw === 'object') {
    return communityLocation({
      label: raw.label || raw.address || undefined,
      address: raw.address || raw.label || undefined,
      lat: typeof raw.lat === 'number' ? raw.lat : raw.latitude,
      lng: typeof raw.lng === 'number' ? raw.lng : raw.longitude,
    });
  }
  return communityLocation({
    label: (typeof raw === 'string' && raw.trim()) || row?.addressLine1 || row?.city || undefined,
    lat: typeof row?.latitude === 'number' ? row.latitude : undefined,
    lng: typeof row?.longitude === 'number' ? row.longitude : undefined,
  });
}

function appView(row: AnyRecord): AnyRecord {
  const id = String(row._id ?? row.id ?? '');
  return {
    ...row,
    id,
    _id: id,
    name: row.name || 'Unnamed Loobricate',
    description: row.description || '',
    address: (() => {
      const place = String(row.addressLine1 || '').trim();
      const city = String(row.city || 'Berlin').trim();
      if (!place) return '';
      return place.toLowerCase().includes(city.toLowerCase()) ? place : `${place}, ${city}`;
    })(),
    adminUsername: row.adminUsername || '',
    tags: row.tags || [],
    type: row.type || 'community',
    joinPolicy: row.joinPolicy === 'invite' ? 'invite' : 'open',
    members: row.members || [],
    admins: row.admins || [],
    dataType: 'loobricate',
    isLoobricate: true,
  };
}

function findCommunityFor(loobricateId: string): Community | undefined {
  return engine
    .listCommunities()
    .find((c) => c.loobricateId === loobricateId || c.id === loobricateId);
}

function ensureCommunityForRow(row: AnyRecord): Community {
  const id = String(row._id ?? row.id);
  const existing = findCommunityFor(id);
  if (existing) {
    // Keep graph metadata fresh when the app row was edited.
    return engine.registerCommunity({
      id: existing.id,
      name: row.name || existing.name,
      description: row.description ?? existing.description,
      location: locationFromRow(row) ?? existing.location,
      loobricateId: id,
    });
  }
  return engine.registerCommunity({
    name: row.name || 'Unnamed Loobricate',
    description: row.description || '',
    location: locationFromRow(row),
    loobricateId: id,
  });
}

async function findRowById(id: string): Promise<AnyRecord | null> {
  const coll = await getCollection();
  const row = await coll.findOne({ _id: id, dataType: 'loobricate' });
  return row || null;
}

/**
 * Every Loobricate must have a profile image. Uploaded images pass through;
 * legacy or blank rows get a deterministic generated Loob avatar, persisted in
 * the app store so readers, search and MCP all see the same URL.
 */
export async function ensureLoobricateRowImage(
  coll: any,
  row: AnyRecord
): Promise<AnyRecord> {
  if (!row || typeof row !== 'object') return row;
  if (isPersistableImageUrl(row.profilePhoto)) return row;
  try {
    const image = await ensureLoobricateProfileFields(row.profilePhoto, row.profilePhotoPath, {
      name: String(row.name || 'Loobricate'),
      type: String(row.type || 'community'),
      seed: String(row._id ?? row.id ?? row.name ?? ''),
    });
    if (!image.generated) {
      return { ...row, profilePhoto: image.profilePhoto, profilePhotoPath: image.profilePhotoPath };
    }
    const next = {
      ...row,
      profilePhoto: image.profilePhoto,
      profilePhotoPath: image.profilePhotoPath,
      updatedAt: new Date().toISOString(),
    };
    if (row._id) {
      try {
        await coll.updateOne(
          { _id: row._id, dataType: 'loobricate' },
          {
            $set: {
              profilePhoto: image.profilePhoto,
              profilePhotoPath: image.profilePhotoPath,
              updatedAt: next.updatedAt,
            },
          }
        );
      } catch (err) {
        console.warn('[loobrary] could not persist generated Loobricate avatar:', err);
      }
    }
    return next;
  } catch (error) {
    console.warn('[loobrary] could not generate Loobricate avatar:', error instanceof Error ? error.message : error);
    return row;
  }
}

async function resolveLoobricate(loobricateId: string): Promise<{
  row: AnyRecord | null;
  community: Community;
}> {
  if (!loobricateId?.trim()) {
    throw new LoobError(400, 'missing_loobricate', 'loobricateId is required');
  }
  const id = loobricateId.trim();
  let row = await findRowById(id);
  if (!row) {
    // A community id (com_…) or a graph-only community also works.
    const comm = findCommunityFor(id);
    if (!comm) {
      throw new LoobError(404, 'loobricate_not_found', `No loobricate or community "${id}"`);
    }
    if (comm.loobricateId) row = await findRowById(String(comm.loobricateId));
    return { row, community: comm };
  }
  return { row, community: ensureCommunityForRow(row) };
}

function resolveAgent(
  input: { agentId?: string; ownerId?: string; name?: string },
  communityId: string
): { agent: Agent; created: boolean } {
  const agentId = input.agentId?.trim();
  if (agentId) {
    const existing = engine.getAgent(agentId);
    return { agent: existing, created: false };
  }
  const ownerId = input.ownerId?.trim();
  if (!ownerId) {
    throw new LoobError(
      400,
      'missing_identity',
      'Provide agentId, or ownerId (plus name if this owner has no agent yet)'
    );
  }
  const existing = engine.findAgentByOwner(ownerId);
  if (existing) return { agent: existing, created: false };
  const name = input.name?.trim();
  if (!name) {
    throw new LoobError(
      400,
      'missing_name',
      `No agent exists for ownerId "${ownerId}" yet; pass name to create one`
    );
  }
  const agent = engine.registerAgent({ ownerId, name, communityId });
  return { agent, created: true };
}

/** Create a Loobricate in the app store and its community in the Loobrary. */
export async function createLoobricate(
  input: CreateLoobricateInput
): Promise<{ loobricate: AnyRecord; community: Community; agent?: Agent }> {
  if (!input || typeof input !== 'object') {
    throw new LoobError(400, 'invalid_body', 'JSON object body required');
  }
  const name = (input.name || '').trim();
  if (!name) throw new LoobError(400, 'missing_name', 'name is required');
  const description = (input.description || '').trim();
  const loc = normalizeLocation(input);
  const now = new Date().toISOString();
  const ownerId = input.ownerId?.trim() || undefined;
  const creatorPseudonym =
    input.creatorPseudonym?.trim() || input.ownerName?.trim() || ownerId || undefined;
  const loobricateType = input.type || 'community';
  const fixedId = input.id?.trim() || undefined;
  const website = /^https?:\/\//i.test(input.website?.trim() || '') ? input.website!.trim() : undefined;
  const addedBy = input.addedBy?.trim() || undefined;
  const profile = await ensureLoobricateProfileFields(
    input.profilePhoto,
    input.profilePhotoPath,
    { name, type: loobricateType, seed: `${ownerId || fixedId || ''}:${name}:${loobricateType}` }
  );

  const doc: AnyRecord = {
    ...(fixedId ? { _id: fixedId } : {}),
    name,
    description,
    type: loobricateType,
    location: loc.label || loc.address || '',
    latitude: loc.lat ?? null,
    longitude: loc.lng ?? null,
    addressLine1: input.addressLine1 || loc.address || '',
    city: input.city || '',
    adminUsername: input.adminUsername?.trim() || undefined,
    adminPassword: input.adminPassword || undefined,
    tags: input.tags || [],
    profilePhoto: profile.profilePhoto,
    profilePhotoPath: profile.profilePhotoPath,
    createdBy: ownerId,
    creatorPseudonym,
    joinPolicy: input.joinPolicy === 'invite' ? 'invite' : 'open',
    ...(website ? { website } : {}),
    ...(addedBy ? { addedBy } : {}),
    members: ownerId ? [ownerId] : [],
    admins: ownerId ? [ownerId] : [],
    dataType: 'loobricate',
    isLoobricate: true,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  const coll = await getCollection();
  const result = await coll.insertOne(doc);
  const id = String(result.insertedId ?? result.inserted_id ?? doc._id ?? '');
  if (!id) throw new LoobError(500, 'create_failed', 'The Loobricate store did not return an id');
  doc._id = id;

  const community = engine.registerCommunity({
    name,
    description,
    location: locationFromRow(doc),
    loobricateId: id,
  });

  let agent: Agent | undefined;
  if (ownerId) {
    const existing = engine.findAgentByOwner(ownerId);
    if (existing && !input.agentId) {
      agent = engine.registerAgent({
        id: existing.id,
        ownerId,
        name: input.agentName?.trim() || existing.name,
        kind: existing.kind,
        communityId: community.id,
      });
    } else if (existing && input.agentId && existing.id === input.agentId.trim()) {
      agent = existing;
    } else {
      agent = engine.registerAgent({
        id: input.agentId?.trim() || undefined,
        ownerId,
        name: input.agentName?.trim() || input.ownerName?.trim() || creatorPseudonym || ownerId,
        communityId: community.id,
      });
    }
  }

  // Mirror the new Loobricate into its creator's app-store connections so a
  // headless create shows up on the creator's profile after login too.
  if (ownerId) {
    try {
      const user = await coll.findOne({ _id: ownerId, dataType: 'userAccount' });
      if (user) {
        const current: any[] = Array.isArray(user.connectedLoobricates)
          ? user.connectedLoobricates
          : [];
        const has = current.some((c) =>
          typeof c === 'string' ? c === id : c?.id === id
        );
        if (!has) {
          await coll.updateOne(
            { _id: ownerId },
            {
              $set: {
                connectedLoobricates: [
                  ...current,
                  { id, name, type: doc.type, role: 'admin' },
                ],
                updatedAt: now,
              },
            }
          );
        }
      }
    } catch (err) {
      console.warn('[loobrary] could not mirror new Loobricate to app store:', err);
    }
  }

  return {
    loobricate: appView(doc),
    community,
    ...(agent ? { agent } : {}),
  };
}

/**
 * Communities whose linked Loobricate still exists in the app store. Graph-only
 * communities (no loobricateId) are real and stay. A community pointing at a
 * deleted Loobricate is an orphan: hide it, never delete it.
 */
export function filterLiveCommunities(
  communities: Community[],
  loobricateRowIds: Iterable<string>
): Community[] {
  const live = new Set<string>();
  for (const id of loobricateRowIds) live.add(String(id));
  return communities.filter((c) => !c.loobricateId || live.has(String(c.loobricateId)));
}

/** All communities that still have their Loobricate (or never had one). */
export async function listLiveCommunities(): Promise<Community[]> {
  const coll = await getCollection();
  const cursor = await coll.find({ dataType: 'loobricate' });
  const rows: AnyRecord[] = await cursor.toArray();
  return filterLiveCommunities(
    engine.listCommunities(),
    rows.map((r) => String(r._id ?? r.id ?? ''))
  );
}

/** List every Loobricate in the app store, merged with its graph community. */
export async function listLoobricates(): Promise<{
  loobricates: AnyRecord[];
  communities: Community[];
}> {
  const coll = await getCollection();
  const cursor = await coll.find({ dataType: 'loobricate' });
  const rawRows: AnyRecord[] = await cursor.toArray();
  const rows: AnyRecord[] = await Promise.all(
    rawRows.map((row) => ensureLoobricateRowImage(coll, row))
  );
  // Hide orphan communities (left over after their Loobricate was deleted).
  const communities = filterLiveCommunities(
    engine.listCommunities(),
    rows.map((r) => String(r._id ?? r.id ?? ''))
  );
  const byLoobricate = new Map<string, Community>();
  for (const c of communities) {
    if (c.loobricateId) byLoobricate.set(String(c.loobricateId), c);
  }
  const loobricates = rows.map((row) => {
    const view = appView(row);
    let community = byLoobricate.get(view.id);
    if (!community) {
      // A Loobricate written before the bridge existed: give it a graph community now.
      community = ensureCommunityForRow(row);
      byLoobricate.set(view.id, community);
      communities.push(community);
    }
    return { ...view, communityId: community.id, community };
  });
  return { loobricates, communities };
}

/** One Loobricate by app id, graph community id, or linked pair. */
export async function getLoobricate(loobricateId: string): Promise<{
  loobricate: AnyRecord;
  community: Community;
}> {
  const { row, community } = await resolveLoobricate(loobricateId);
  if (!row) {
    throw new LoobError(404, 'loobricate_not_found', `No Loobricate "${loobricateId}" in the app store`);
  }
  const coll = await getCollection();
  const withImage = await ensureLoobricateRowImage(coll, row);
  return { loobricate: appView(withImage), community };
}

/**
 * Join a Loobricate (headless equivalent of the app's "add to loobricate").
 * Idempotent: an agent already in the community is returned unchanged.
 */
export async function joinLoobricate(input: JoinLoobricateInput): Promise<{
  loobricate: AnyRecord | null;
  community: Community;
  agent: Agent;
  alreadyMember: boolean;
  agentCreated: boolean;
}> {
  if (!input || typeof input !== 'object') {
    throw new LoobError(400, 'invalid_body', 'JSON object body required');
  }
  const { row, community } = await resolveLoobricate(input.loobricateId);
  const agentIdIn = input.agentId?.trim();
  const ownerIdIn = input.ownerId?.trim();
  if (!agentIdIn && !ownerIdIn) {
    throw new LoobError(
      400,
      'missing_identity',
      'Provide agentId, or ownerId (plus name if this owner has no agent yet)'
    );
  }
  // Check the invite gate before resolveAgent, which registers a brand-new
  // agent straight into the community.
  const existing = agentIdIn ? engine.getAgent(agentIdIn) : engine.findAgentByOwner(ownerIdIn!);
  const memberBefore = Boolean(
    existing && engine.listAgents(community.id).some((a) => a.id === existing.id)
  );
  const ownerKey = String(existing?.ownerId || ownerIdIn || '');
  const placeAdmins: string[] = Array.isArray(row?.admins) ? row!.admins.map(String) : [];
  if (row?.joinPolicy === 'invite' && !memberBefore && !(ownerKey && placeAdmins.includes(ownerKey))) {
    throw new LoobError(
      403,
      'invite_only',
      'This Loobricate is invite only. Ask an admin to add you.'
    );
  }
  const { agent, created } = resolveAgent(input, community.id);
  const alreadyMember =
    memberBefore || engine.listAgents(community.id).some((a) => a.id === agent.id);
  let finalAgent = agent;
  if (!alreadyMember) {
    finalAgent = engine.registerAgent({
      id: agent.id,
      ownerId: agent.ownerId,
      name: agent.name,
      kind: agent.kind,
      companionId: agent.companionId,
      communityId: community.id,
    });
  }
  if (row) {
    const ownerId = input.ownerId?.trim() || agent.ownerId;
    try {
      const coll = await getCollection();
      const members: string[] = row.members || [];
      if (ownerId && !members.includes(ownerId)) {
        await coll.updateOne(
          { _id: row._id },
          { $set: { members: [...members, ownerId], updatedAt: new Date().toISOString() } }
        );
      }
      // Legacy string list kept in sync for older clients; the data route
      // derives connectedLoobricates from members/admins.
      const user = await coll.findOne({ _id: ownerId, dataType: 'userAccount' });
      if (user) {
        const current: any[] = Array.isArray(user.connectedLoobricates)
          ? user.connectedLoobricates
          : [];
        const has = current.some((c) =>
          typeof c === 'string' ? c === String(row._id) : c?.id === String(row._id)
        );
        if (!has) {
          await coll.updateOne(
            { _id: ownerId },
            {
              $set: {
                connectedLoobricates: [
                  ...current,
                  { id: String(row._id), name: row.name || community.name, type: row.type || 'community', role: 'member' },
                ],
                updatedAt: new Date().toISOString(),
              },
            }
          );
        }
      }
    } catch (err) {
      // The graph join already succeeded; do not fail the headless call if
      // the legacy app-store mirror cannot be updated.
      console.warn('[loobrary] could not mirror join to app store:', err);
    }
  }
  // Return the fresh row so callers see the updated members list and graph
  // community id without another round-trip.
  let fresh: AnyRecord | null = row;
  if (row?._id && String(row._id)) {
    try {
      const freshRow = await findRowById(String(row._id));
      if (freshRow) fresh = freshRow;
    } catch {
      /* keep the pre-update row */
    }
  }
  if (fresh) {
    const coll = await getCollection();
    fresh = await ensureLoobricateRowImage(coll, fresh);
  }
  const loobricate = fresh ? { ...appView(fresh), communityId: community.id, community } : null;
  return {
    loobricate,
    community,
    agent: finalAgent,
    alreadyMember,
    agentCreated: created,
  };
}

/** Join a Loobricate (if needed) and offer a resource into it. */
export async function addResourceToLoobricate(input: AddResourceInput): Promise<{
  loobricate: AnyRecord | null;
  community: Community;
  agent: Agent;
  resource: Resource & { owner: Agent };
  alreadyMember: boolean;
  agentCreated: boolean;
}> {
  if (!input || typeof input !== 'object') {
    throw new LoobError(400, 'invalid_body', 'JSON object body required');
  }
  const joined = await joinLoobricate({
    loobricateId: input.loobricateId,
    agentId: input.agentId,
    ownerId: input.ownerId,
    name: input.name,
  });
  const photos = await prepareResourcePhotos(input.photos, {
    title: input.title,
    kind: input.kind,
    tags: input.tags,
    seed: `${joined.loobricate?._id || input.loobricateId}:${input.title}`,
  });
  const resource = engine.offerResource({
    agentId: joined.agent.id,
    communityId: joined.community.id,
    kind: input.kind,
    title: input.title,
    description: input.description,
    category: input.category,
    tags: input.tags,
    location: input.location,
    availability: input.availability,
    lendingTerms: input.lendingTerms,
    photos,
    houseGear: input.houseGear === true,
  });
  return { ...joined, resource };
}
