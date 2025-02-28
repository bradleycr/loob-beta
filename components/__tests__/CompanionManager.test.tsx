/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import CompanionManager, { baseLoobCompanion, defaultCompanions } from '../CompanionManager';
import { GlobalStateProvider, useGlobalState } from '../GlobalStateContext';

// Mock the GlobalStateContext
jest.mock('../GlobalStateContext', () => ({
  ...jest.requireActual('../GlobalStateContext'),
  useGlobalState: jest.fn()
}));

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn()
  }),
  useSearchParams: () => ({
    get: jest.fn()
  })
}));

// Setup window mock for SSR checks
const originalWindow = global.window;
beforeAll(() => {
  // @ts-ignore
  delete global.window;
});

afterAll(() => {
  global.window = originalWindow;
});

// Mock fetch
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve({})
  })
) as jest.Mock;

// Custom render function that wraps component with necessary providers
const customRender = (ui: React.ReactElement) => {
  return render(
    <div id="modal-root">
      {ui}
    </div>
  );
};

describe('CompanionManager', () => {
  const mockOnClose = jest.fn();
  const mockOnSelect = jest.fn();
  const defaultProps = {
    isOpen: true,
    onClose: mockOnClose,
    onSelect: mockOnSelect
  };

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    
    // Reset document body before each test
    document.body.innerHTML = '';
    const modalRoot = document.createElement('div');
    modalRoot.setAttribute('id', 'modal-root');
    document.body.appendChild(modalRoot);
  });

  describe('Anonymous User View', () => {
    beforeEach(() => {
      (useGlobalState as jest.Mock).mockReturnValue({
        userId: null,
        isAnonymous: true,
        discoveredCompanions: [],
        activeCompanion: null
      });
    });

    it('should render base Loob companion for anonymous users', () => {
      customRender(<CompanionManager {...defaultProps} />);

      expect(screen.getByText('Your Active Companion')).toBeInTheDocument();
      expect(screen.getByText(baseLoobCompanion.name)).toBeInTheDocument();
      expect(screen.getByText(baseLoobCompanion.description)).toBeInTheDocument();
      expect(screen.getByText('Log in to unlock more companions with unique abilities!')).toBeInTheDocument();
    });

    it('should show login button for anonymous users', () => {
      const { getByText } = customRender(<CompanionManager {...defaultProps} />);
      expect(getByText('Log In →')).toBeInTheDocument();
    });

    it('should display base Loob traits', () => {
      customRender(<CompanionManager {...defaultProps} />);
      baseLoobCompanion.traits?.forEach(trait => {
        expect(screen.getByText(trait)).toBeInTheDocument();
      });
    });
  });

  describe('Logged-in User View', () => {
    const mockDiscoveredCompanion = defaultCompanions[0];
    
    beforeEach(() => {
      (useGlobalState as jest.Mock).mockReturnValue({
        userId: 'test-user-id',
        isAnonymous: false,
        discoveredCompanions: [mockDiscoveredCompanion],
        activeCompanion: baseLoobCompanion
      });
    });

    it('should render available companions for logged-in users', async () => {
      customRender(<CompanionManager {...defaultProps} />);
      
      await waitFor(() => {
        // Should show base Loob
        expect(screen.getByText(baseLoobCompanion.name)).toBeInTheDocument();
        
        // Should show discovered companion
        expect(screen.getByText(mockDiscoveredCompanion.name)).toBeInTheDocument();
      });
    });

    it('should allow companion selection', async () => {
      customRender(<CompanionManager {...defaultProps} />);
      
      // Click on a companion card
      const companionCard = await screen.findByText(mockDiscoveredCompanion.name);
      await userEvent.click(companionCard);
      
      // Make Active Companion button should be visible
      const actionButton = await screen.findByText('Make Active Companion');
      expect(actionButton).toBeInTheDocument();
    });

    it('should handle companion activation', async () => {
      // Mock localStorage
      const mockUserState = {
        discoveredCompanions: [mockDiscoveredCompanion]
      };
      localStorage.setItem('userState', JSON.stringify(mockUserState));

      customRender(<CompanionManager {...defaultProps} />);
      
      // Select and activate companion
      const companionCard = await screen.findByText(mockDiscoveredCompanion.name);
      await userEvent.click(companionCard);
      
      const actionButton = await screen.findByText('Make Active Companion');
      await userEvent.click(actionButton);

      // Should show loading state
      expect(await screen.findByText('Summoning Companion...')).toBeInTheDocument();

      // Wait for the activation to complete
      await waitFor(() => {
        expect(mockOnSelect).toHaveBeenCalledWith(mockDiscoveredCompanion);
        expect(mockOnClose).toHaveBeenCalled();
      });

      // Verify API call
      expect(fetch).toHaveBeenCalledWith(
        `/api/users/test-user-id/companions`,
        expect.any(Object)
      );
    });

    it('should handle companion activation error', async () => {
      // Mock fetch to return error
      (global.fetch as jest.Mock).mockImplementationOnce(() =>
        Promise.resolve({
          ok: false
        })
      );

      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

      customRender(<CompanionManager {...defaultProps} />);
      
      // Select and activate companion
      const companionCard = await screen.findByText(mockDiscoveredCompanion.name);
      await userEvent.click(companionCard);
      
      const actionButton = await screen.findByText('Make Active Companion');
      await userEvent.click(actionButton);

      await waitFor(() => {
        expect(consoleSpy).toHaveBeenCalledWith('Failed to persist companion data to AstraDB');
      });

      consoleSpy.mockRestore();
    });
  });

  describe('Modal Behavior', () => {
    beforeEach(() => {
      (useGlobalState as jest.Mock).mockReturnValue({
        userId: 'test-user-id',
        isAnonymous: false,
        discoveredCompanions: [],
        activeCompanion: baseLoobCompanion
      });
    });

    it('should not render when isOpen is false', async () => {
      customRender(<CompanionManager {...defaultProps} isOpen={false} />);
      await waitFor(() => {
        expect(screen.queryByText('Choose Your Companion')).not.toBeInTheDocument();
      });
    });

    it('should close when clicking the close button', async () => {
      customRender(<CompanionManager {...defaultProps} />);
      const closeButton = await screen.findByText('✕');
      await userEvent.click(closeButton);
      expect(mockOnClose).toHaveBeenCalled();
    });

    it('should show companion info modal when clicking the info button', async () => {
      customRender(<CompanionManager {...defaultProps} />);
      const infoButton = await screen.findByText('Companion Guide');
      await userEvent.click(infoButton);
      expect(await screen.findByText('Companion Guide')).toBeInTheDocument();
    });
  });
});
