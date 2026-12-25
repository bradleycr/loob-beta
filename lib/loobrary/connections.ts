// Shared helpers for the user <-> loobricate membership contract.
//
// A user account stores `connectedLoobricates` as objects: { id, name, type, role }.
// Older documents may still contain bare string ids, so every helper here reads
// both shapes and writes objects.

export type ConnectionRole = 'admin' | 'member';

export interface LoobricateConnection {
  id: string;
  name: string;
  type: string;
  role: ConnectionRole;
}

export function connectionId(entry: unknown): string {
  if (!entry) return '';
  if (typeof entry === 'string') return entry;
  if (typeof entry === 'object') {
    const record = entry as Record<string, unknown>;
    return String(record.id ?? record._id ?? record.loobricateId ?? '');
  }
  return String(entry);
}

export function connectionRole(entry: unknown): ConnectionRole | undefined {
  if (entry && typeof entry === 'object') {
    const role = (entry as Record<string, unknown>).role;
    if (role === 'admin' || role === 'member') return role;
  }
  return undefined;
}

/**
 * The account ids that identify `user` in membership lists. Only ids: a
 * pseudonym or display name is user-chosen and never proves identity.
 */
export function identityKeys(user: any): string[] {
  if (!user) return [];
  return [...new Set([user._id, user.id].filter(Boolean).map(String))];
}

export function isMemberKey(list: unknown, key: string): boolean {
  return Array.isArray(list) && list.some((value) => String(value) === key);
}

/**
 * Insert or update a connection for `conn.id`, removing duplicates left behind
 * by the old `$addToSet`-with-objects code path. Other entries keep their shape.
 */
export function upsertConnection(entries: unknown, conn: LoobricateConnection): any[] {
  const list = Array.isArray(entries) ? entries : [];
  const others = list.filter((entry) => connectionId(entry) !== conn.id);
  return [...others, conn];
}

export function removeConnection(entries: unknown, id: string): any[] {
  const list = Array.isArray(entries) ? entries : [];
  return list.filter((entry) => connectionId(entry) !== id);
}

export function findConnection(entries: unknown, id: string): LoobricateConnection | undefined {
  if (!Array.isArray(entries)) return undefined;
  for (const entry of entries) {
    if (connectionId(entry) !== id) continue;
    if (entry && typeof entry === 'object') {
      const record = entry as Record<string, any>;
      return {
        id,
        name: String(record.name || 'Loobricate'),
        type: String(record.type || 'community'),
        role: connectionRole(entry) || 'member',
      };
    }
    return { id, name: 'Loobricate', type: 'community', role: 'member' };
  }
  return undefined;
}

export function roleForKeys(
  members: unknown,
  admins: unknown,
  keys: string[]
): ConnectionRole {
  return keys.some((key) => isMemberKey(admins, key)) ? 'admin' : 'member';
}

export class MembershipError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'MembershipError';
    this.status = status;
  }
}

export interface MembershipTarget {
  userId?: string;
  username?: string;
}

export async function findUserForMembership(
  collection: any,
  target: MembershipTarget
): Promise<any | null> {
  if (target.userId) {
    const byId = await collection.findOne({ _id: target.userId, dataType: 'userAccount' });
    if (byId) return byId;
  }
  if (target.username) {
    const byPseudonym = await collection.findOne({
      pseudonym: target.username,
      dataType: 'userAccount',
    });
    if (byPseudonym) return byPseudonym;
    const byId = await collection.findOne({ _id: target.username, dataType: 'userAccount' });
    if (byId) return byId;
  }
  return null;
}

/**
 * Add or remove a user from a loobricate and mirror the change into the user's
 * `connectedLoobricates`. This is the single writer for membership changes.
 */
export async function changeMembership(
  collection: any,
  loobricateId: string,
  target: MembershipTarget,
  action: 'add' | 'remove'
): Promise<{
  loobricate: any;
  user: any;
  members: string[];
  admins: string[];
  connectedLoobricates: any[];
}> {
  if (!loobricateId) throw new MembershipError('Loobricate ID is required', 400);
  if (!target.userId && !target.username) {
    throw new MembershipError('userId or username is required', 400);
  }
  if (action !== 'add' && action !== 'remove') {
    throw new MembershipError('Invalid action', 400);
  }

  const loobricate = await collection.findOne({ _id: loobricateId, dataType: 'loobricate' });
  if (!loobricate) throw new MembershipError('Loobricate not found', 404);

  const user = await findUserForMembership(collection, target);
  if (!user) throw new MembershipError('User not found', 404);

  const keys = identityKeys(user);
  // Membership lists store account ids only. Rows that still hold names are
  // legacy data: they grant nothing and are replaced by the id on the next write.
  const key = keys[0];
  if (!key) throw new MembershipError('User has no account id', 400);
  let members: string[] = Array.isArray(loobricate.members)
    ? loobricate.members.map(String)
    : [];
  let admins: string[] = Array.isArray(loobricate.admins)
    ? loobricate.admins.map(String)
    : [];

  const withoutKeys = (list: string[]) => list.filter((value) => !keys.includes(value));

  if (action === 'add') {
    members = [...withoutKeys(members), key];
    // Adding someone who is already an admin must not silently demote them.
    admins = [...new Set(admins)];
  } else {
    members = withoutKeys(members);
    admins = withoutKeys(admins);
  }

  const role: ConnectionRole = keys.some((value) => admins.includes(value))
    ? 'admin'
    : 'member';

  await collection.updateOne(
    { _id: loobricateId, dataType: 'loobricate' },
    {
      $set: {
        members,
        admins,
        updatedAt: new Date().toISOString(),
      },
    }
  );

  const conn: LoobricateConnection = {
    id: loobricateId,
    name: String(loobricate.name || 'Loobricate'),
    type: String(loobricate.type || 'community'),
    role,
  };
  const connectedLoobricates =
    action === 'add'
      ? upsertConnection(user.connectedLoobricates, conn)
      : removeConnection(user.connectedLoobricates, loobricateId);

  await collection.updateOne(
    { _id: user._id },
    {
      $set: {
        connectedLoobricates,
        updatedAt: new Date().toISOString(),
      },
    }
  );

  return {
    loobricate: { ...loobricate, members, admins },
    user: { ...user, connectedLoobricates },
    members,
    admins,
    connectedLoobricates,
  };
}

export function toLoobricateView(doc: any, role?: ConnectionRole) {
  const id = String(doc._id ?? doc.id ?? '');
  return {
    id,
    name: doc.name || 'Unnamed Loobricate',
    description: doc.description || '',
    addressLine1: doc.addressLine1 || '',
    city: doc.city || 'Berlin',
    address: doc.addressLine1
      ? `${doc.addressLine1}, ${doc.city || 'Berlin'}`
      : '',
    adminUsername: doc.adminUsername || '',
    tags: doc.tags || [],
    type: doc.type || 'community',
    joinPolicy: doc.joinPolicy === 'invite' ? 'invite' : 'open',
    members: Array.isArray(doc.members) ? doc.members : [],
    admins: Array.isArray(doc.admins) ? doc.admins : [],
    email: doc.email,
    location: doc.location,
    dataType: 'loobricate' as const,
    isLoobricate: true,
    role,
    profilePhoto: doc.profilePhoto,
    profilePhotoPath: doc.profilePhotoPath,
    coverPhoto: doc.coverPhoto,
    coverPhotoPath: doc.coverPhotoPath,
  };
}

/**
 * Canonical connected loobricates for a user: union of loobricate membership
 * records and the user's own `connectedLoobricates` mirror. Stored references
 * remain visible even when their loobricate record is missing.
 */
export async function resolveUserConnections(collection: any, user: any): Promise<any[]> {
  const keys = identityKeys(user);
  const storedEntries = Array.isArray(user?.connectedLoobricates)
    ? user.connectedLoobricates
    : [];
  const storedById = new Map<string, any>();
  for (const entry of storedEntries) {
    const id = connectionId(entry);
    if (id) storedById.set(id, entry);
  }

  const loobricates = await collection.find({ dataType: 'loobricate' }).toArray();
  const seen = new Set<string>();
  const result: any[] = [];

  for (const l of loobricates) {
    const id = String(l._id ?? l.id ?? '');
    if (!id) continue;
    const member =
      keys.some((key) => isMemberKey(l.members, key) || isMemberKey(l.admins, key)) ||
      storedById.has(id);
    if (!member) continue;
    const canonicalRole = roleForKeys(l.members, l.admins, keys);
    const stored = storedById.get(id);
    const role =
      keys.some((key) => isMemberKey(l.admins, key))
        ? 'admin'
        : connectionRole(stored) || canonicalRole;
    seen.add(id);
    result.push(toLoobricateView(l, role));
  }

  for (const [id, entry] of storedById.entries()) {
    if (seen.has(id)) continue;
    const stored = findConnection([entry], id);
    result.push({
      ...toLoobricateView(
        {
          _id: id,
          name: stored?.name || 'Loobricate',
          type: stored?.type || 'community',
        },
        stored?.role || 'member'
      ),
    });
  }

  return result;
}
