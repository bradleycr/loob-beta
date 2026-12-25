import {
  changeMembership,
  connectionId,
  findUserForMembership,
  identityKeys,
  MembershipError,
  resolveUserConnections,
  roleForKeys,
} from '../connections';

type Doc = Record<string, any>;

function matches(doc: Doc, query: Doc): boolean {
  return Object.entries(query).every(([key, value]) => {
    const actual = doc[key];
    if (value && typeof value === 'object' && '$in' in value) {
      return (value.$in as any[]).some((candidate) => String(candidate) === String(actual));
    }
    return actual === value;
  });
}

function makeCollection(initial: Doc[]) {
  const docs = initial.map((doc) => JSON.parse(JSON.stringify(doc))) as Doc[];
  return {
    docs,
    async findOne(query: Doc) {
      return docs.find((doc) => matches(doc, query)) || null;
    },
    find(query: Doc) {
      return {
        async toArray() {
          return docs.filter((doc) => matches(doc, query));
        },
      };
    },
    async updateOne(query: Doc, update: { $set: Doc }) {
      const doc = docs.find((candidate) => matches(candidate, query));
      if (doc) Object.assign(doc, update.$set);
      return { matchedCount: doc ? 1 : 0, modifiedCount: doc ? 1 : 0 };
    },
  };
}

function seed() {
  return makeCollection([
    {
      _id: 'user-1',
      dataType: 'userAccount',
      pseudonym: 'ada',
      connectedLoobricates: [],
    },
    {
      _id: 'loob-1',
      dataType: 'loobricate',
      name: 'The Workshop',
      type: 'venue',
      members: [],
      admins: ['user-1'],
    },
  ]);
}

describe('connection helpers', () => {
  it('reads ids and roles from string and object entries', () => {
    expect(connectionId('loob-1')).toBe('loob-1');
    expect(connectionId({ id: 'loob-2', role: 'admin' })).toBe('loob-2');
    expect(connectionId({ _id: 'loob-3' })).toBe('loob-3');
    expect(connectionId(null)).toBe('');
  });

  it('uses account ids only, never the pseudonym', () => {
    expect(identityKeys({ _id: 'user-1', pseudonym: 'ada' })).toEqual(['user-1']);
    expect(identityKeys({ _id: 'user-1', id: 'user-1', pseudonym: 'ada' })).toEqual(['user-1']);
    expect(identityKeys({ id: 'user-2', pseudonym: 'ada' })).toEqual(['user-2']);
  });
});

describe('changeMembership', () => {
  it('adds a member and mirrors an object connection onto the user', async () => {
    const collection = seed();
    const result = await changeMembership(collection, 'loob-1', { username: 'ada' }, 'add');

    expect(result.members).toEqual(['user-1']);
    expect(result.connectedLoobricates).toEqual([
      { id: 'loob-1', name: 'The Workshop', type: 'venue', role: 'admin' },
    ]);
    const stored = await collection.findOne({ _id: 'user-1' });
    expect(stored?.connectedLoobricates).toHaveLength(1);
  });

  it('does not demote an existing admin when they are added', async () => {
    const collection = seed();
    const result = await changeMembership(collection, 'loob-1', { userId: 'user-1' }, 'add');
    expect(result.admins).toContain('user-1');
  });

  it('stores the account id even when the row still lists a legacy pseudonym', async () => {
    const collection = seed();
    await collection.updateOne({ _id: 'loob-1' }, { $set: { admins: ['ada'] } });
    const user = { _id: 'user-1', pseudonym: 'ada' };

    // A legacy name in admins grants nothing: the write stores the id and the
    // role comes from ids only.
    const result = await changeMembership(collection, 'loob-1', { userId: 'user-1' }, 'add');
    expect(result.members).toEqual(['user-1']);
    expect(result.connectedLoobricates).toEqual([
      { id: 'loob-1', name: 'The Workshop', type: 'venue', role: 'member' },
    ]);
    expect(roleForKeys(result.members, result.admins, identityKeys(user))).toBe('member');
  });

  it('removes both membership and stored connection', async () => {
    const collection = seed();
    await changeMembership(collection, 'loob-1', { userId: 'user-1' }, 'add');
    const result = await changeMembership(collection, 'loob-1', { userId: 'user-1' }, 'remove');

    expect(result.members).not.toContain('user-1');
    expect(result.connectedLoobricates).toEqual([]);
  });

  it('rejects invalid actions, unknown loobricates and unknown users', async () => {
    const collection = seed();

    await expect(
      changeMembership(collection, 'loob-1', { userId: 'user-1' }, 'bogus' as any)
    ).rejects.toMatchObject({ status: 400 });

    await expect(
      changeMembership(collection, 'missing', { userId: 'user-1' }, 'add')
    ).rejects.toBeInstanceOf(MembershipError);

    await expect(
      changeMembership(collection, 'loob-1', { username: 'nobody' }, 'add')
    ).rejects.toMatchObject({ status: 404 });
  });

  it('finds users by id or pseudonym', async () => {
    const collection = seed();
    expect((await findUserForMembership(collection, { userId: 'user-1' }))?.pseudonym).toBe('ada');
    expect((await findUserForMembership(collection, { username: 'ada' }))?._id).toBe('user-1');
  });
});

describe('resolveUserConnections', () => {
  it('returns membership records with the resolved role', async () => {
    const collection = seed();
    const user = await collection.findOne({ _id: 'user-1' });
    const result = await resolveUserConnections(collection, user);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: 'loob-1', name: 'The Workshop', role: 'admin' });
  });

  it('keeps legacy string connections even when the loobricate is missing', async () => {
    const collection = makeCollection([
      { _id: 'user-1', dataType: 'userAccount', pseudonym: 'ada', connectedLoobricates: [] },
    ]);
    const user = { _id: 'user-1', pseudonym: 'ada', connectedLoobricates: ['ghost-id'] };
    const result = await resolveUserConnections(collection, user);
    expect(result.map((entry) => entry.id)).toEqual(['ghost-id']);
  });

  it('dedupes a connection present in both membership and stored mirror', async () => {
    const collection = seed();
    const user = {
      _id: 'user-1',
      pseudonym: 'ada',
      connectedLoobricates: [{ id: 'loob-1', role: 'member' }],
    };
    const result = await resolveUserConnections(collection, user);
    expect(result.filter((entry) => entry.id === 'loob-1')).toHaveLength(1);
    // The membership record says admin, so the canonical role wins.
    expect(result[0].role).toBe('admin');
  });
});
