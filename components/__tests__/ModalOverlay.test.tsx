import { screen, fireEvent } from '@testing-library/react';
import { renderWithProviders } from '../../test/setup';
import { ModalOverlay } from '../ModalOverlay';

describe('ModalOverlay', () => {
  const mockProps = {
    onClose: jest.fn(),
    isOpen: true,
    children: <div>Test Content</div>
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders without crashing', () => {
    renderWithProviders(<ModalOverlay {...mockProps} />);
    expect(screen.getByTestId('modal-overlay')).toBeInTheDocument();
  });

  it('displays children when open', () => {
    renderWithProviders(<ModalOverlay {...mockProps} />);
    expect(screen.getByText('Test Content')).toBeInTheDocument();
  });

  it('does not render anything when closed', () => {
    renderWithProviders(<ModalOverlay {...mockProps} isOpen={false} />);
    expect(screen.queryByTestId('modal-overlay')).not.toBeInTheDocument();
  });

  it('calls onClose when clicking overlay', () => {
    renderWithProviders(<ModalOverlay {...mockProps} />);
    fireEvent.click(screen.getByTestId('modal-overlay'));
    expect(mockProps.onClose).toHaveBeenCalled();
  });

  it('does not call onClose when clicking modal content', () => {
    renderWithProviders(<ModalOverlay {...mockProps} />);
    fireEvent.click(screen.getByText('Test Content'));
    expect(mockProps.onClose).not.toHaveBeenCalled();
  });
});
