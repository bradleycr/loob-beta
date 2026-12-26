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

  it('puts three places in the middle bar: Explore, Chat and Loobrary', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} />);
    });

    const slider = document.querySelector('.slider-container') as HTMLElement;
    expect(slider).not.toBeNull();
    const sliderButtons = slider.querySelectorAll('.slider-button');
    expect(sliderButtons).toHaveLength(3);
    expect(screen.getByLabelText('Explore the map')).toBeInTheDocument();
    expect(screen.getByLabelText('Chat')).toBeInTheDocument();
    expect(screen.getByLabelText('Loobrary')).toBeInTheDocument();
    // Labels under the icons give the three places their names.
    expect(slider.querySelector('.slider-button__label')).not.toBeNull();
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

  it('opens each of the three centre places from the bar', async () => {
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

  it('highlights Loobrary when you are there', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} activeView={"Loobrary"} />);
    });

    const pill = document.querySelector('.slider-pill') as HTMLElement;
    expect(pill.className).toContain('active-library');
    expect(pill.className).not.toContain('is-hidden');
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
    expect(pill.className).not.toMatch(/active-chat|active-library|active-explore/);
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

  it('keeps one back arrow on a place page: the header arrow is mobile-only', async () => {
    const originalWidth = window.innerWidth;
    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1280 });
      await act(async () => {
        renderWithProviders(<Header {...defaultProps} activeView={"LoobricateProfile"} />);
      });
      await waitFor(() => {
        expect(screen.queryByLabelText('Back to Map')).toBeNull();
      });

      // On a phone the bottom bar carries the arrow; the page's own 44px
      // button is at the other end of the screen.
      Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 375 });
      await act(async () => {
        window.dispatchEvent(new Event('resize'));
      });
      await waitFor(() => {
        expect(screen.getByLabelText('Back to Map')).toBeInTheDocument();
      });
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
