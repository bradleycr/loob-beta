import { screen, fireEvent } from '@testing-library/react';
import { renderWithProviders } from '../../test/setup';import { renderWithProviders } from '../../test/setup';
import { renderWithProviders } from '../../test/setup';import { GameOfLife } from '../GameOfLife';
import { renderWithProviders } from '../../test/setup';
describe('GameOfLife', () => {
  const mockProps = {
    onClose: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders without crashing', () => {
    renderWithProviders(<GameOfLife {...mockProps} />);
    expect(screen.getByText("Conway's Game of Life")).toBeInTheDocument();
  });

  it('displays control buttons', () => {
    renderWithProviders(<GameOfLife {...mockProps} />);
    expect(screen.getByText('Start')).toBeInTheDocument();
    expect(screen.getByText('Clear')).toBeInTheDocument();
    expect(screen.getByText('Randomize')).toBeInTheDocument();
  });

  it('toggles start/stop button text', () => {
    renderWithProviders(<GameOfLife {...mockProps} />);
    const button = screen.getByText('Start');
    fireEvent.click(button);
    expect(screen.getByText('Stop')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Stop'));
    expect(screen.getByText('Start')).toBeInTheDocument();
  });

  it('calls onClose when close button is clicked', () => {
    renderWithProviders(<GameOfLife {...mockProps} />);
    fireEvent.click(screen.getByText('×'));
    expect(mockProps.onClose).toHaveBeenCalled();
  });
});
