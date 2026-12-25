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

  it('renders logo image', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} />);
    });
    
    // Update to match the actual alt text in the component
    const logo = screen.getByAltText('Loob');
    expect(logo).toBeInTheDocument();
  });

  it('renders navigation buttons with proper accessibility labels', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} />);
    });
    
    await waitFor(() => {
      expect(screen.getByLabelText('Add menu')).toBeInTheDocument();
      expect(screen.getByLabelText('NFC Reader')).toBeInTheDocument();
      expect(screen.getByLabelText('Profile')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    });
  });

  it('draws the Chat tab with a shipped PNG icon, never the favicon', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} />);
    });

    // The favicon.ico here is a PNG with the wrong extension, so next/image
    // refused it and the tab showed a broken image with "Lo" alt text.
    const slider = document.querySelector('.slider-container') as HTMLElement;
    const img = slider.querySelector('.slider-button img') as HTMLImageElement;
    expect(img).not.toBeNull();
    const src = decodeURIComponent(img.getAttribute('src') || '');
    expect(src).toContain('LoobLogo.png');
    expect(src).not.toContain('favicon');
  });

  it('keeps the centre pill to Chat and Explore, with the Loobrary under "+"', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} />);
    });

    // Centre navigation has only the two main views now.
    const slider = document.querySelector('.slider-container') as HTMLElement;
    expect(slider).not.toBeNull();
    const sliderButtons = slider.querySelectorAll('.slider-button');
    expect(sliderButtons).toHaveLength(2);

    // The Loobrary tab is gone from the centre; it lives in the "+" menu.
    expect(screen.getByLabelText('Explore the map')).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /Loobrary/i })).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Add menu'));
    });

    expect(screen.getByRole('menuitem', { name: /Add an entry/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Loobrary/i })).toBeInTheDocument();
  });

  it('calls toggleView when navigation buttons are clicked', async () => {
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

  it('hides the tab highlight on views that are not a centre tab', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} activeView={"Loobrary"} />);
    });

    const pill = document.querySelector('.slider-pill') as HTMLElement;
    expect(pill.className).toContain('is-hidden');
    expect(screen.getByLabelText('Chat')).not.toHaveClass('active');
    expect(screen.getByLabelText('Explore the map')).not.toHaveClass('active');
    // ...and the "+" trigger carries the active state instead.
    expect(screen.getByLabelText('Add menu')).toHaveClass('active');
  });

  it('hides the tab highlight on the Add entry view too', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} activeView={"AddEntry"} />);
    });

    const pill = document.querySelector('.slider-pill') as HTMLElement;
    expect(pill.className).toContain('is-hidden');
    expect(pill.className).not.toMatch(/active-chat|active-discover/);
    expect(screen.getByLabelText('Chat')).not.toHaveClass('active');
    expect(screen.getByLabelText('Explore the map')).not.toHaveClass('active');
    expect(screen.getByLabelText('Add menu')).toHaveClass('active');
  });

  it('keeps the tab highlight on the centre tabs', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} activeView={"Map"} />);
    });

    const pill = document.querySelector('.slider-pill') as HTMLElement;
    expect(pill.className).toContain('active-discover');
    expect(pill.className).not.toContain('is-hidden');
    expect(screen.getByLabelText('Explore the map')).toHaveClass('active');
  });

  it('opens the Loobrary from the "+" menu', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} />);
    });

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Add menu'));
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: /Loobrary/i }));
    });

    expect(mockToggleView).toHaveBeenCalledWith('Loobrary');
  });
});
