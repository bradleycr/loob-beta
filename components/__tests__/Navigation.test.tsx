import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Navigation } from '../Navigation';

describe('Navigation', () => {
  it('renders every primary destination', () => {
    render(<Navigation currentView="Chat" onViewChange={jest.fn()} />);

    for (const label of ['Profile', 'Map', 'Chat', 'Scan', 'Add']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
  });

  it('requests the selected view when a destination is clicked', () => {
    const onViewChange = jest.fn();
    render(<Navigation currentView="Chat" onViewChange={onViewChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Map' }));
    expect(onViewChange).toHaveBeenCalledWith('Map');

    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(onViewChange).toHaveBeenCalledWith('AddEntry');
  });
});
