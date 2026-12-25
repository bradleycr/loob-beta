import {
  countLoobricatePeople,
  loobricatePublicView,
  loobricatePrivateView,
} from '../publicView';

const row = {
  _id: 'loob-2',
  dataType: 'loobricate',
  name: 'Koma Back Room',
  description: 'A back room with a long table.',
  addressLine1: 'Kottbuser Damm 1',
  city: 'Berlin',
  joinPolicy: 'open',
  members: ['user-a', 'user-b', 'user-a'],
  admins: ['user-a', 'user-c'],
  email: 'owner@example.com',
  adminPassword: 'nope',
};

const PRIVATE_KEYS = ['email', 'adminPassword', 'members', 'admins'];

describe('public view of a place: people count only', () => {
  it('counts each person once across members and admins', () => {
    expect(countLoobricatePeople(row)).toBe(3);
    expect(countLoobricatePeople({ _id: 'x' })).toBe(0);
  });

  it('exposes a memberCount and never ids or names', () => {
    const pub = loobricatePublicView(row, { userId: 'user-b' });
    expect(pub.memberCount).toBe(3);
    expect(pub.viewerIsMember).toBe(true);
    for (const key of PRIVATE_KEYS) expect(pub).not.toHaveProperty(key);
    expect(JSON.stringify(pub)).not.toContain('user-');
  });

  it('answers viewerIsMember for the verified viewer only', () => {
    expect(loobricatePublicView(row, { userId: 'user-b' }).viewerIsMember).toBe(true);
    expect(loobricatePublicView(row, { userId: 'user-c' }).viewerIsMember).toBe(true);
    expect(loobricatePublicView(row, { userId: 'stranger' }).viewerIsMember).toBe(false);
    // Signed out: no hint about who is in.
    expect(loobricatePublicView(row)).not.toHaveProperty('viewerIsMember');
    expect(loobricatePublicView(row, null)).not.toHaveProperty('viewerIsMember');
  });

  it('carries the community id so the place page can ask for its shelf', () => {
    expect(loobricatePublicView({ ...row, communityId: 'com_koma' }).communityId).toBe('com_koma');
    expect(loobricatePublicView({ ...row, community: { id: 'com_koma' } }).communityId).toBe('com_koma');
  });

  it('gives admins the count on the private view too', () => {
    expect(loobricatePrivateView(row).memberCount).toBe(3);
  });
});
