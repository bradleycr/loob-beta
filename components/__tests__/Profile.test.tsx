import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { Profile } from '../Profile';
import { renderWithProviders } from '../../test/setup';

// Mock the global state functions
jest.mock('../GlobalStateContext', () => ({
  ...jest.requireActual('../GlobalStateContext'),
  useGlobalState: () => ({
    userId: 'mock-user-id',
    pseudonym: 'TestUser',
    email: 'test@example.com',
    phone: '123-456-7890',
    isAnonymous: false,
    clearUserState: jest.fn(),
    discoveredCompanions: [],
    setView: jest.fn(),
    setActiveLoobricate: jest.fn(),
    setUserState: jest.fn(),
    activeCompanion: null,
    hasChosenCompanion: true,
    globalSetActiveLoobricate: jest.fn(),
    connectedLoobricates: [
      {
        id: 'loobricate-1',
        name: 'Test Loobricate',
        description: 'Test Description',
        address: 'Test Address',
        adminUsername: 'admin',
        tags: ['test'],
        type: 'community',
        members: [],
        admins: [],
        profilePhoto: 'https://example.com/photo.jpg',
        role: 'admin',
        dataType: 'loobricate'
      }
    ],
    setConnectedLoobricates: jest.fn()
  })
}));

// Mock fetch for API calls
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve({
      entries: [
        {
          id: 'entry-1',
          title: 'Test Entry',
          description: 'Test Description',
          offeringType: 'venue',
          photos: ['https://example.com/photo.jpg'],
          createdAt: '2023-01-01',
          status: 'available',
          loobricateId: 'loobricate-1',
          createdBy: 'mock-user-id',
          creatorPseudonym: 'TestUser'
        }
      ],
      discoveries: []
    })
  })
) as jest.Mock;

describe('Profile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders without crashing', () => {
    renderWithProviders(<Profile />);
    expect(screen.getByText(/TestUser/i)).toBeInTheDocument();
  });

  it('displays connected loobricates as badges', async () => {
    renderWithProviders(<Profile />);
    expect(screen.getByText('Test Loobricate')).toBeInTheDocument();
  });

  it('calls toggleView when a loobricate badge is clicked', async () => {
    const mockToggleView = jest.fn();
    const mockSetActiveLoobricate = jest.fn();
    
    renderWithProviders(
      <Profile 
        toggleView={mockToggleView} 
        setActiveLoobricate={mockSetActiveLoobricate}
      />
    );
    
    const badge = screen.getByText('Test Loobricate');
    await userEvent.click(badge);
    
    expect(mockSetActiveLoobricate).toHaveBeenCalled();
    expect(mockToggleView).toHaveBeenCalledWith('LoobricateProfile');
  });

  it('allows editing entries when edit button is clicked', async () => {
    renderWithProviders(<Profile />);
    
    // Wait for entries to be loaded
    await waitFor(() => {
      expect(screen.getByText('Test Entry')).toBeInTheDocument();
    });

    // Click the edit button
    const editButton = screen.getByLabelText('Edit Test Entry');
    await userEvent.click(editButton);
    
    // Check if the edit modal is opened
    await waitFor(() => {
      expect(screen.getByText(/Edit venue/i)).toBeInTheDocument();
    });
  });
});
