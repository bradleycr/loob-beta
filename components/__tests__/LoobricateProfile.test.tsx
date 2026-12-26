import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { LoobricateProfile } from '../LoobricateProfile';
import { renderWithProviders } from '../../test/setup';

// Mock props for LoobricateProfile
const mockProps = {
  loobricate: {
    id: '1',
    name: 'Test Loobricate',
    description: 'Test Description',
    address: 'Test Address',
    adminUsername: 'admin',
    tags: ['test'],
    type: 'community',
    members: [],
    admins: [],
    dataType: 'loobricate'
  } as any,
  onClose: jest.fn()
};

describe('LoobricateProfile', () => {
  it('renders without crashing', () => {
    renderWithProviders(<LoobricateProfile {...mockProps} />);
  });

  it('does not offer a separate password-based Admin Login', () => {
    renderWithProviders(<LoobricateProfile {...mockProps} />);
    expect(screen.queryByText(/Admin Login/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('manage-loobricate-button')).not.toBeInTheDocument();
  });

  it('reads like a reward page: plain words, no Listings or Community Vibe jargon', async () => {
    const place = {
      id: 'loob-2',
      name: 'Koma Back Room',
      description: 'A back room with a long table.',
      addressLine1: 'Kottbusser Damm 1',
      city: 'Berlin',
      website: 'https://koma.example/',
      joinPolicy: 'open',
      members: [],
      admins: [],
      memberCount: 2,
      dataType: 'loobricate',
    } as any;
    // A place opened from a payload that only carries the place id: the
    // page asks the server which community holds its shelf.
    const shelfUrls: string[] = [];
    (global.fetch as jest.Mock).mockImplementation((url: string) => {
      if (String(url) === '/api/loobricates/loob-2') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ id: 'loob-2', name: 'Koma Back Room', communityId: 'com-koma' }),
        });
      }
      if (String(url).startsWith('/api/loobrary/resources')) {
        shelfUrls.push(String(url));
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              resources: [
                {
                  id: 'res-1',
                  title: 'Long table',
                  kind: 'space',
                  communityId: 'com-koma',
                  owner: { name: 'Tobi' },
                },
              ],
            }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    renderWithProviders(<LoobricateProfile loobricate={place} onClose={jest.fn()} />, {
      userId: 'user-x',
      pseudonym: 'Visitor',
      isAnonymous: false,
      connectedLoobricates: [],
    });

    expect(screen.getByRole('heading', { name: 'Koma Back Room' })).toBeInTheDocument();
    expect(screen.getByText('A back room with a long table.')).toBeInTheDocument();
    expect(screen.getByText('Kottbusser Damm 1, Berlin')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'koma.example' })).toHaveAttribute(
      'href',
      'https://koma.example/'
    );
    expect(screen.getByText('2 people are in')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Long table')).toBeInTheDocument();
    });
    expect(screen.getByText('From Tobi')).toBeInTheDocument();
    expect(screen.getByText(/People with things on the shelf: Tobi/)).toBeInTheDocument();
    // The shelf is read against the community the server resolved, not the place id.
    expect(shelfUrls.some((u) => u.includes('communityId=com-koma'))).toBe(true);
    expect(shelfUrls.some((u) => u.includes('communityId=loob-2'))).toBe(false);

    for (const jargon of [/Add New Listing/i, /Community Vibe/i, /Compare Your Vibe/i, /Listings/]) {
      expect(screen.queryByText(jargon)).not.toBeInTheDocument();
    }
  });

  it('offers Show on the map, and Join turns into You\'re in', async () => {
    const place = {
      id: 'loob-2',
      name: 'Koma Back Room',
      description: 'A back room.',
      members: [],
      admins: [],
      memberCount: 1,
      joinPolicy: 'open',
      dataType: 'loobricate',
    } as any;

    (global.fetch as jest.Mock).mockImplementation((url: string, init?: any) => {
      if (String(url) === '/api/loobricates/loob-2/members' && init?.method === 'PUT') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ members: ['user-x'], admins: [], connectedLoobricates: [] }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ resources: [] }) });
    });

    const onShowOnMap = jest.fn();
    renderWithProviders(
      <LoobricateProfile loobricate={place} onClose={jest.fn()} onShowOnMap={onShowOnMap} />,
      {
        userId: 'user-x',
        pseudonym: 'Visitor',
        isAnonymous: false,
        connectedLoobricates: [],
      }
    );

    const join = screen.getByRole('button', { name: /Join Koma Back Room/i });
    fireEvent.click(join);

    await waitFor(() => {
      expect(screen.getByTestId('place-youre-in')).toHaveTextContent(/You.re in/);
    });
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/loobricates/loob-2/members',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ userId: 'user-x', action: 'add' }),
      })
    );
    // A member can leave again.
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Leave$/ })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Show on the map/i }));
    expect(onShowOnMap).toHaveBeenCalledWith('loob-2');
  });

  it('shows You\'re in and a Leave button to someone who is already a member', async () => {
    const place = {
      id: 'loob-2',
      name: 'Koma Back Room',
      members: ['user-x'],
      admins: ['someone-else'],
      joinPolicy: 'open',
      dataType: 'loobricate',
    } as any;

    (global.fetch as jest.Mock).mockImplementation((url: string, init?: any) => {
      if (String(url) === '/api/loobricates/loob-2/members' && init?.method === 'PUT') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ members: [], admins: ['someone-else'], connectedLoobricates: [] }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ resources: [] }) });
    });

    renderWithProviders(<LoobricateProfile loobricate={place} onClose={jest.fn()} />, {
      userId: 'user-x',
      pseudonym: 'Visitor',
      isAnonymous: false,
      connectedLoobricates: [],
    });

    expect(screen.getByTestId('place-youre-in')).toBeInTheDocument();
    expect(screen.getByText('2 people are in')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Leave$/ }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/loobricates/loob-2/members',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ userId: 'user-x', action: 'remove' }),
        })
      );
    });
    await waitFor(() => {
      expect(screen.queryByTestId('place-youre-in')).not.toBeInTheDocument();
    });
  });

  it('keeps the Loob-added note and offers no Join on an invite-only place', () => {
    const place = {
      id: 'loob-3',
      name: 'Secret Studio',
      unclaimed: true,
      joinPolicy: 'invite',
      members: [],
      admins: [],
      dataType: 'loobricate',
    } as any;

    (global.fetch as jest.Mock).mockImplementation(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ resources: [] }) })
    );

    renderWithProviders(<LoobricateProfile loobricate={place} onClose={jest.fn()} />, {
      userId: 'user-x',
      pseudonym: 'Visitor',
      isAnonymous: false,
      connectedLoobricates: [],
    });

    expect(screen.getByText('Added by Loob, not yet claimed')).toBeInTheDocument();
    const invite = screen.getByRole('button', { name: /Invite only/i });
    expect(invite).toBeDisabled();
  });

  it('lets an admin manage the Loobricate from their signed-in account', async () => {
    renderWithProviders(<LoobricateProfile {...mockProps} />, {
      userId: 'user-1',
      pseudonym: 'TestUser',
      isAnonymous: false,
      connectedLoobricates: [
        {
          id: '1',
          name: 'Test Loobricate',
          description: '',
          address: '',
          adminUsername: '',
          tags: [],
          type: 'community',
          members: ['user-1'],
          admins: ['user-1'],
          role: 'admin',
          dataType: 'loobricate',
        },
      ],
    });

    const manage = screen.getByTestId('manage-loobricate-button');
    expect(manage).toHaveTextContent('Manage Loobricate');
    fireEvent.click(manage);

    await waitFor(() => {
      expect(document.querySelector('.loobricate-admin-container')).toBeInTheDocument();
    });
    expect(document.querySelector('input[type="password"]')).toBeNull();
    expect(screen.queryByLabelText(/Admin Password/i)).not.toBeInTheDocument();
  });

  it('gives the standalone page one header and marks it as the main view', () => {
    const place = {
      id: 'loob-2',
      name: 'Koma Back Room',
      description: 'A back room with a long table.',
      members: [],
      admins: [],
      joinPolicy: 'open',
      dataType: 'loobricate',
    } as any;
    (global.fetch as jest.Mock).mockImplementation(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ resources: [] }) })
    );

    renderWithProviders(
      <LoobricateProfile loobricate={place} onClose={jest.fn()} isMainView />
    );

    expect(document.querySelector('.loobricate-profile-content.main-view')).toBeInTheDocument();
    expect(screen.getByText('Place on the map')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Koma Back Room' })).toBeInTheDocument();
    expect(screen.getByText('A back room with a long table.')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Join Koma Back Room/i })
    ).toHaveClass('place-btn-primary');
  });

  it('shows an empty shelf that says what could go there, with one action, to a member', async () => {
    const place = {
      id: 'loob-2',
      name: 'Koma Back Room',
      description: 'A back room.',
      members: ['user-x'],
      admins: [],
      joinPolicy: 'open',
      dataType: 'loobricate',
    } as any;
    (global.fetch as jest.Mock).mockImplementation(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ resources: [] }) })
    );
    const onAddToShelf = jest.fn();

    renderWithProviders(
      <LoobricateProfile loobricate={place} onClose={jest.fn()} onAddToShelf={onAddToShelf} />,
      {
        userId: 'user-x',
        pseudonym: 'Visitor',
        isAnonymous: false,
        connectedLoobricates: [],
      }
    );

    await waitFor(() => {
      expect(screen.getByText('Nothing on the shelf yet')).toBeInTheDocument();
    });
    expect(
      screen.getByText(/A long table, a spare projector, a skill someone can teach/i)
    ).toBeInTheDocument();
    const shelfButtons = screen.getAllByRole('button', { name: /Put something on the shelf/i });
    expect(shelfButtons).toHaveLength(1);
    fireEvent.click(shelfButtons[0]);
    expect(onAddToShelf).toHaveBeenCalledTimes(1);
  });

  it('after joining, Show on the map leads, You\'re in is a small status, Leave is a quiet text action', () => {
    const place = {
      id: 'loob-2',
      name: 'Koma Back Room',
      description: 'A back room.',
      members: ['user-x'],
      admins: ['someone-else'],
      joinPolicy: 'open',
      dataType: 'loobricate',
    } as any;
    (global.fetch as jest.Mock).mockImplementation(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ resources: [] }) })
    );
    const onShowOnMap = jest.fn();

    renderWithProviders(
      <LoobricateProfile
        loobricate={place}
        onClose={jest.fn()}
        onShowOnMap={onShowOnMap}
      />,
      {
        userId: 'user-x',
        pseudonym: 'Visitor',
        isAnonymous: false,
        connectedLoobricates: [],
      }
    );

    const show = screen.getByRole('button', { name: /Show on the map/i });
    expect(show).toHaveClass('place-btn-primary');
    const status = document.querySelector('.place-status');
    expect(status).not.toBeNull();
    expect(status).toContainElement(screen.getByTestId('place-youre-in'));
    const leave = screen.getByRole('button', { name: /^Leave$/ });
    expect(leave).toHaveClass('place-btn-text');
    expect(leave).not.toHaveClass('place-btn-primary');
  });

  it('draws its pixel building for the badge and never shows the automatic initials picture', () => {
    const place = {
      id: 'loob-2',
      name: 'Koma Back Room',
      description: 'A back room.',
      members: [],
      admins: [],
      joinPolicy: 'open',
      type: 'community',
      profilePhoto:
        '/api/images/loob-images/loobricates/f8e3ea6e507b9988cf27f8ff-loobricate-d2ace31c088d.svg',
      dataType: 'loobricate',
    } as any;
    (global.fetch as jest.Mock).mockImplementation(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ resources: [] }) })
    );

    renderWithProviders(<LoobricateProfile loobricate={place} onClose={jest.fn()} />, {
      userId: 'user-x',
      pseudonym: 'Visitor',
      isAnonymous: false,
      connectedLoobricates: [],
    });

    const badge = document.querySelector('.profile-photo .space-icon');
    expect(badge).not.toBeNull();
    expect(badge).toHaveAttribute('data-kind', 'drawing');
    // The generated initials picture is not an upload: it is not rendered.
    expect(document.querySelector('.profile-photo .space-icon__photo')).toBeNull();
    expect(document.querySelector('.profile-photo svg.space-icon__art')).not.toBeNull();
  });

  it('keeps a real uploaded picture, and falls back to the building if it fails', () => {
    const place = {
      id: 'loob-2b',
      name: 'Koma Back Room',
      description: 'A back room.',
      members: [],
      admins: [],
      joinPolicy: 'open',
      type: 'community',
      profilePhoto: 'https://example.com/entry-photos/koma-room.jpg',
      dataType: 'loobricate',
    } as any;
    (global.fetch as jest.Mock).mockImplementation(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ resources: [] }) })
    );

    renderWithProviders(<LoobricateProfile loobricate={place} onClose={jest.fn()} />, {
      userId: 'user-x',
      pseudonym: 'Visitor',
      isAnonymous: false,
      connectedLoobricates: [],
    });

    const badge = document.querySelector('.profile-photo .space-icon');
    expect(badge).toHaveAttribute('data-kind', 'photo');
    const img = document.querySelector('.profile-photo .space-icon__photo') as HTMLImageElement;
    expect(img).toHaveAttribute('src', place.profilePhoto);

    // The picture fails: never a broken image, the pixel building takes over.
    fireEvent.error(img);
    expect(document.querySelector('.profile-photo .space-icon')).toHaveAttribute('data-kind', 'drawing');
    expect(document.querySelector('.profile-photo .space-icon__photo')).toBeNull();
    expect(document.querySelector('.profile-photo svg.space-icon__art')).not.toBeNull();
  });

  it('shows a back control at the top that calls onClose', () => {
    const onClose = jest.fn();
    (global.fetch as jest.Mock).mockImplementation(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ resources: [] }) })
    );

    renderWithProviders(
      <LoobricateProfile loobricate={mockProps.loobricate} onClose={onClose} isMainView />,
      { userId: 'user-x', pseudonym: 'Visitor', isAnonymous: false, connectedLoobricates: [] }
    );

    const back = screen.getByRole('button', { name: /Back to the map/i });
    expect(back).toBeInTheDocument();
    fireEvent.click(back);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('leaves on Escape, the same as the back arrow', () => {
    const onClose = jest.fn();
    (global.fetch as jest.Mock).mockImplementation(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ resources: [] }) })
    );

    renderWithProviders(<LoobricateProfile loobricate={mockProps.loobricate} onClose={onClose} />, {
      userId: 'user-x',
      pseudonym: 'Visitor',
      isAnonymous: false,
      connectedLoobricates: [],
    });

    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    // Other keys do nothing.
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('draws a building instead of initials, even when the name would make an awkward monogram', () => {
    const place = {
      id: 'loob-3',
      name: 'Walk3 Cafe',
      description: 'Coffee by the canal.',
      members: [],
      admins: [],
      joinPolicy: 'open',
      type: 'venue',
      dataType: 'loobricate',
    } as any;
    (global.fetch as jest.Mock).mockImplementation(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ resources: [] }) })
    );

    renderWithProviders(<LoobricateProfile loobricate={place} onClose={jest.fn()} />, {
      userId: 'user-x',
      pseudonym: 'Visitor',
      isAnonymous: false,
      connectedLoobricates: [],
    });

    const badge = document.querySelector('.profile-photo .space-icon');
    expect(badge).toHaveAttribute('data-kind', 'drawing');
    expect(badge?.textContent).toBe('');
  });

  it('does not show "How this place feels": it was never real data about the place', () => {
    const place = {
      id: 'loob-2',
      name: 'Koma Back Room',
      description: 'A back room.',
      members: ['user-x'],
      admins: [],
      joinPolicy: 'open',
      dataType: 'loobricate',
    } as any;
    (global.fetch as jest.Mock).mockImplementation(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ resources: [] }) })
    );

    renderWithProviders(<LoobricateProfile loobricate={place} onClose={jest.fn()} />, {
      userId: 'user-x',
      pseudonym: 'Visitor',
      isAnonymous: false,
      connectedLoobricates: ['loob-2'],
    });

    expect(screen.queryByText(/How this place feels/i)).not.toBeInTheDocument();
    expect(document.querySelector('.place-feel')).toBeNull();
    expect(screen.queryByRole('button', { name: /Compare with you/i })).not.toBeInTheDocument();
  });
});
