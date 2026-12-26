import { screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Header } from '../Header';
import { renderWithProviders } from '../../test/setup';
import { act } from 'react-dom/test-utils';

// Mock the HeaderContext
jest.mock('../HeaderContext', () => ({
  ...jest.requireActual('../HeaderContext'),
  useHeader: () => ({
    isMenuOpen: false,
    toggleMenu: jest.fn(),
    closeMenu: jest.fn()
  })
}));

describe('Header', () => {
  // Mock the required props
  const mockToggleView = jest.fn();
  const defaultProps = {
    toggleView: mockToggleView,
    activeView: "Chat" as const,
    onConfigureClick: jest.fn()
  };

  // Clear all mocks before each test
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders without crashing', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} />);
    });

    expect(screen.getByRole('banner')).toBeInTheDocument();
  });

  it('splits the bar two-two-two: Loobrary and + left, Explore and Chat in the pill, Profile and Settings right', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} />);
    });

    const slider = document.querySelector('.slider-container') as HTMLElement;
    expect(slider).not.toBeNull();
    const sliderButtons = slider.querySelectorAll('.slider-button');
    // Two sections in the middle pill, not three.
    expect(sliderButtons).toHaveLength(2);
    expect(screen.getByLabelText('Explore the map')).toBeInTheDocument();
    expect(screen.getByLabelText('Chat')).toBeInTheDocument();
    // Loobrary is its own tab on the far left, outside the pill.
    const loobrary = screen.getByLabelText('Loobrary');
    expect(loobrary).toBeInTheDocument();
    expect(slider.contains(loobrary)).toBe(false);

    // Left to right, every button in the bar sits where 2-2-2 says.
    const order = Array.from(
      document.querySelectorAll('.header-container button[aria-label]')
    ).map((b) => b.getAttribute('aria-label'));
    expect(order).toEqual([
      'Loobrary',
      'Add menu',
      'Explore the map',
      'Chat',
      'Profile',
      'Settings',
    ]);

    // Labels under the icons give the middle places their names on desktop,
    // and the Loobrary tab carries its own name.
    expect(slider.querySelector('.slider-button__label')).not.toBeNull();
    expect(loobrary.querySelector('.nav-tab__label')).not.toBeNull();
  });

  it('draws the Chat tab with a chat bubble, never the Loob logo', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} />);
    });

    const chatTab = screen.getByLabelText('Chat');
    const icons = chatTab.querySelectorAll('svg');
    expect(icons.length).toBeGreaterThan(0);
    // The brand mark is out of the Chat tab: no image at all.
    expect(chatTab.querySelectorAll('img')).toHaveLength(0);
    expect(document.querySelector('.slider-button img')).toBeNull();
  });

  it('renders the side buttons with proper accessibility labels', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} />);
    });

    await waitFor(() => {
      expect(screen.getByLabelText('Loobrary')).toBeInTheDocument();
      expect(screen.getByLabelText('Add menu')).toBeInTheDocument();
      expect(screen.getByLabelText('Profile')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    });
    // The QR/NFC scanner left the bar for the "+" menu.
    expect(screen.queryByLabelText('NFC Reader')).not.toBeInTheDocument();
  });

  it('keeps the scanner in the "+" menu and lights the "+" on its views', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} activeView={"NFCReader"} />);
    });

    const pill = document.querySelector('.slider-pill') as HTMLElement;
    expect(pill.className).toContain('is-hidden');
    expect(screen.getByLabelText('Add menu')).toHaveClass('active');

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Add menu'));
    });
    expect(screen.getByRole('menuitem', { name: /Add an entry/i })).toBeInTheDocument();
    const scan = screen.getByRole('menuitem', { name: /Scan a code or tag/i });
    expect(scan).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /Loobrary/i })).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(scan);
    });
    expect(mockToggleView).toHaveBeenCalledWith('NFCReader');
  });

  it('calls toggleView when "Add an entry" is chosen', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} />);
    });

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Add menu'));
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: /Add an entry/i }));
    });

    expect(mockToggleView).toHaveBeenCalledWith('AddEntry');
  });

  it('opens Loobrary, Explore and Chat from the bar', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} />);
    });

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Explore the map'));
    });
    expect(mockToggleView).toHaveBeenCalledWith('Map');

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Loobrary'));
    });
    expect(mockToggleView).toHaveBeenCalledWith('Loobrary');

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Chat'));
    });
    expect(mockToggleView).toHaveBeenCalledWith('Chat');
  });

  it('highlights Loobrary when you are there, and hides the pill', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} activeView={"Loobrary"} />);
    });

    // Loobrary lives outside the pill: its own tab lights up and the pill's
    // highlight is hidden, so there is one clear active place.
    const pill = document.querySelector('.slider-pill') as HTMLElement;
    expect(pill.className).toContain('is-hidden');
    expect(pill.className).not.toContain('active-explore');
    expect(pill.className).not.toContain('active-chat');
    expect(screen.getByLabelText('Loobrary')).toHaveClass('active');
    expect(screen.getByLabelText('Chat')).not.toHaveClass('active');
    expect(screen.getByLabelText('Explore the map')).not.toHaveClass('active');
  });

  it('highlights Chat when you are in chat', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} activeView={"Chat"} />);
    });

    const pill = document.querySelector('.slider-pill') as HTMLElement;
    expect(pill.className).toContain('active-chat');
    expect(pill.className).not.toContain('is-hidden');
    expect(screen.getByLabelText('Chat')).toHaveClass('active');
  });

  it('highlights Explore on the Map', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} activeView={"Map"} />);
    });

    const pill = document.querySelector('.slider-pill') as HTMLElement;
    expect(pill.className).toContain('active-explore');
    expect(pill.className).not.toContain('is-hidden');
    expect(screen.getByLabelText('Explore the map')).toHaveClass('active');
  });

  it('keeps Explore highlighted on a place page', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} activeView={"LoobricateProfile"} />);
    });

    const pill = document.querySelector('.slider-pill') as HTMLElement;
    expect(pill.className).toContain('active-explore');
    expect(screen.getByLabelText('Explore the map')).toHaveClass('active');
  });

  it('hides the tab highlight on the Add entry view', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} activeView={"AddEntry"} />);
    });

    const pill = document.querySelector('.slider-pill') as HTMLElement;
    expect(pill.className).toContain('is-hidden');
    expect(pill.className).not.toMatch(/active-chat|active-explore/);
    expect(screen.getByLabelText('Chat')).not.toHaveClass('active');
    expect(screen.getByLabelText('Explore the map')).not.toHaveClass('active');
    expect(screen.getByLabelText('Loobrary')).not.toHaveClass('active');
    expect(screen.getByLabelText('Add menu')).toHaveClass('active');
  });

  it('opens Settings on arrival when the /settings route asks', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} openSettings />);
    });

    const overlay = document.querySelector('.settings-overlay');
    expect(overlay).not.toBeNull();
    expect(overlay?.className).toContain('visible');
  });

  it('leaves the back control to the place page: no back arrow in the bar on a phone or desktop', async () => {
    const originalWidth = window.innerWidth;
    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1280 });
      await act(async () => {
        renderWithProviders(<Header {...defaultProps} activeView={"LoobricateProfile"} />);
      });
      expect(screen.queryByLabelText('Back to Map')).toBeNull();

      // On a phone the 2-2-2 row stays whole: six buttons, no room for an
      // arrow. The place page already has its own back button.
      Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 375 });
      await act(async () => {
        window.dispatchEvent(new Event('resize'));
      });
      await waitFor(() => {
        expect(screen.queryByLabelText('Back to Map')).toBeNull();
      });
      const buttons = document.querySelectorAll('.header-container button[aria-label]');
      expect(Array.from(buttons).map((b) => b.getAttribute('aria-label'))).toEqual([
        'Loobrary',
        'Add menu',
        'Explore the map',
        'Chat',
        'Profile',
        'Settings',
      ]);
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: originalWidth });
    }
  });

  it('hides the tab highlight on Profile', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} activeView={"Profile"} />);
    });

    const pill = document.querySelector('.slider-pill') as HTMLElement;
    expect(pill.className).toContain('is-hidden');
    expect(screen.getByLabelText('Profile')).toHaveClass('active');
  });
});
