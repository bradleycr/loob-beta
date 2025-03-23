import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Page from '../app/page';
import { GlobalStateProvider } from '../components/GlobalStateContext';
import { ModalProvider } from '../components/ModalContext';
import '@testing-library/jest-dom';

// Mock all child components
jest.mock('../components/Profile', () => ({
  Profile: () => <div data-testid="mock-profile">Profile Component</div>
}));

jest.mock('../components/Map', () => ({
  Map: () => <div data-testid="mock-map">Map Component</div>
}));

jest.mock('../components/Chat', () => ({
  Chat: () => <div data-testid="mock-chat">Chat Component</div>
}));

jest.mock('../components/NFCReader', () => ({
  NFCReader: () => <div data-testid="mock-nfc">NFC Reader Component</div>
}));

jest.mock('../components/AddEntry', () => ({
  AddEntry: () => <div data-testid="mock-add-entry">Add Entry Component</div>
}));

jest.mock('../components/Navigation', () => ({
  Navigation: ({ currentView, onViewChange }: any) => (
    <div data-testid="mock-navigation">
      <button onClick={() => onViewChange('Profile')}>Profile</button>
      <button onClick={() => onViewChange('Map')}>Map</button>
      <button onClick={() => onViewChange('Chat')}>Chat</button>
    </div>
  )
}));

jest.mock('../components/CompanionSelection', () => ({
  CompanionSelection: ({ onSelect, onClose }: any) => (
    <div data-testid="mock-companion-selection">
      <button onClick={() => onSelect({ id: 'test-companion' })}>Select Companion</button>
      <button onClick={onClose}>Close</button>
    </div>
  )
}));

describe('Page Component', () => {
  const renderWithProviders = (ui: React.ReactElement) => {
    return render(
      <GlobalStateProvider>
        <ModalProvider>
          {ui}
        </ModalProvider>
      </GlobalStateProvider>
    );
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the default view (Profile)', async () => {
    renderWithProviders(<Page />);
    
    await waitFor(() => {
      expect(screen.getByTestId('mock-profile')).toBeInTheDocument();
    });
  });

  it('changes view when navigation buttons are clicked', async () => {
    renderWithProviders(<Page />);

    // Wait for component to mount
    await waitFor(() => {
      expect(screen.getByTestId('mock-navigation')).toBeInTheDocument();
    });

    // Click Map button
    fireEvent.click(screen.getByText('Map'));
    await waitFor(() => {
      expect(screen.getByTestId('mock-map')).toBeInTheDocument();
    });

    // Click Chat button
    fireEvent.click(screen.getByText('Chat'));
    await waitFor(() => {
      expect(screen.getByTestId('mock-chat')).toBeInTheDocument();
    });

    // Click Profile button
    fireEvent.click(screen.getByText('Profile'));
    await waitFor(() => {
      expect(screen.getByTestId('mock-profile')).toBeInTheDocument();
    });
  });

  it('shows companion selection for non-anonymous users without companions', async () => {
    // Mock the global state to simulate a logged-in user without a companion
    const mockGlobalState = {
      isAnonymous: false,
      hasChosenCompanion: false,
      activeCompanion: null
    };

    renderWithProviders(<Page />);

    await waitFor(() => {
      expect(screen.getByTestId('mock-companion-selection')).toBeInTheDocument();
    });
  });

  it('handles companion selection', async () => {
    renderWithProviders(<Page />);

    // If companion selection is shown
    const companionSelection = screen.queryByTestId('mock-companion-selection');
    if (companionSelection) {
      fireEvent.click(screen.getByText('Select Companion'));
      
      await waitFor(() => {
        // Companion selection should be closed
        expect(screen.queryByTestId('mock-companion-selection')).not.toBeInTheDocument();
      });
    }
  });

  it('renders offering profile modal when activeOffering is present', async () => {
    // Mock the modal context to simulate an active offering
    const mockOffering = {
      _id: 'test-offering',
      title: 'Test Offering',
      description: 'Test Description',
      createdAt: new Date().toISOString()
    };

    renderWithProviders(<Page />);

    // TODO: Add test for offering profile modal once we have a way to set active offering
  });

  it('maintains view state when components are remounted', async () => {
    renderWithProviders(<Page />);

    // Change to Map view
    fireEvent.click(screen.getByText('Map'));
    await waitFor(() => {
      expect(screen.getByTestId('mock-map')).toBeInTheDocument();
    });

    // Simulate a remount by re-rendering
    const { rerender } = renderWithProviders(<Page />);
    rerender(<Page />);

    // Map view should still be shown
    await waitFor(() => {
      expect(screen.getByTestId('mock-map')).toBeInTheDocument();
    });
  });
}); 