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
    (global.fetch as jest.Mock).mockImplementation((url: string) => {
      if (String(url).startsWith('/api/loobrary/resources')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              resources: [
                {
                  id: 'res-1',
                  title: 'Long table',
                  kind: 'space',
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
});
