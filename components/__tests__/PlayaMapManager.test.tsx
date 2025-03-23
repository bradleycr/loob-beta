import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { PlayaMapManager } from '../PlayaMapManager';

// Mock the PlayaMap component since it uses dynamic imports that Jest can't handle
jest.mock('../PlayaMap', () => {
  return {
    __esModule: true,
    default: ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => (
      isOpen ? (
        <div data-testid="mock-playa-map">
          <button onClick={onClose} data-testid="close-btn">Close Map</button>
        </div>
      ) : null
    )
  };
});

describe('PlayaMapManager', () => {
  it('renders the button and not the map initially', () => {
    render(<PlayaMapManager />);
    
    // Button should be visible
    const button = screen.getByRole('button', { name: /open black rock city map/i });
    expect(button).toBeInTheDocument();
    
    // Map should not be visible initially
    const map = screen.queryByTestId('mock-playa-map');
    expect(map).not.toBeInTheDocument();
  });
  
  it('opens the map when the button is clicked', () => {
    render(<PlayaMapManager />);
    
    // Click the button to open the map
    const button = screen.getByRole('button', { name: /open black rock city map/i });
    fireEvent.click(button);
    
    // Map should now be visible
    const map = screen.getByTestId('mock-playa-map');
    expect(map).toBeInTheDocument();
  });
  
  it('closes the map when the close button is clicked', () => {
    render(<PlayaMapManager />);
    
    // Open the map
    const openButton = screen.getByRole('button', { name: /open black rock city map/i });
    fireEvent.click(openButton);
    
    // Map should be visible
    expect(screen.getByTestId('mock-playa-map')).toBeInTheDocument();
    
    // Click the close button
    const closeButton = screen.getByTestId('close-btn');
    fireEvent.click(closeButton);
    
    // Map should no longer be visible
    expect(screen.queryByTestId('mock-playa-map')).not.toBeInTheDocument();
  });
  
  it('applies custom className to the button', () => {
    render(<PlayaMapManager className="custom-class" />);
    
    const button = screen.getByRole('button', { name: /open black rock city map/i });
    expect(button).toHaveClass('custom-class');
  });
}); 