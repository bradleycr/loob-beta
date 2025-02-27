import { screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Header } from '../Header';
import { renderWithProviders } from '../../test/setup';

describe('Header', () => {
  // Mock the required props
  const mockToggleView = jest.fn();
  const defaultProps = {
    toggleView: mockToggleView,
    activeView: "Chat" as const,
    onConfigureClick: jest.fn()
  };

  it('renders without crashing', () => {
    renderWithProviders(<Header {...defaultProps} />);
    expect(screen.getByRole('banner')).toBeInTheDocument();
  });

  it('renders logo image', () => {
    renderWithProviders(<Header {...defaultProps} />);
    // Update to match the actual alt text in the component
    const logo = screen.getByAltText('Loob');
    expect(logo).toBeInTheDocument();
  });

  it('renders navigation buttons with proper accessibility labels', () => {
    renderWithProviders(<Header {...defaultProps} />);
    expect(screen.getByLabelText('Add Entry')).toBeInTheDocument();
    expect(screen.getByLabelText('NFC Reader')).toBeInTheDocument();
    expect(screen.getByLabelText('Profile')).toBeInTheDocument();
    expect(screen.getByLabelText('Settings')).toBeInTheDocument();
  });

  it('applies active class to current view button', () => {
    // Set the activeView to AddEntry to test the active class
    renderWithProviders(<Header {...defaultProps} activeView="AddEntry" />);
    const addEntryButton = screen.getByLabelText('Add Entry');
    fireEvent.click(addEntryButton);
    // Check if the button itself has the active class
    expect(addEntryButton).toHaveClass('icon-button');
    // The parent element should have the active class
    expect(addEntryButton).toHaveClass('active');
  });
});
