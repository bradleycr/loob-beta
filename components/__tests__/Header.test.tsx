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
      expect(screen.getByLabelText('Add Entry')).toBeInTheDocument();
      expect(screen.getByLabelText('NFC Reader')).toBeInTheDocument();
      expect(screen.getByLabelText('Profile')).toBeInTheDocument();
      expect(screen.getByLabelText('Settings')).toBeInTheDocument();
    });
  });

  it('calls toggleView when navigation buttons are clicked', async () => {
    await act(async () => {
      renderWithProviders(<Header {...defaultProps} />);
    });
    
    const addEntryButton = screen.getByLabelText('Add Entry');
    
    await act(async () => {
      fireEvent.click(addEntryButton);
    });
    
    expect(mockToggleView).toHaveBeenCalledWith('AddEntry');
  });
});
