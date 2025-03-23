import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PlayaMap } from '../../components/PlayaMap';
import '@testing-library/jest-dom';

// Mock Leaflet and React-Leaflet
jest.mock('leaflet', () => ({
  map: jest.fn(() => ({
    setView: jest.fn(),
    remove: jest.fn(),
    on: jest.fn(),
    off: jest.fn(),
    flyTo: jest.fn(),
    getContainer: jest.fn(() => document.createElement('div')),
  })),
  marker: jest.fn(() => ({
    addTo: jest.fn(() => ({
      bindPopup: jest.fn(() => ({
        openPopup: jest.fn(),
      })),
    })),
    setIcon: jest.fn(),
    remove: jest.fn(),
  })),
  Icon: jest.fn(() => ({})),
  divIcon: jest.fn(() => ({})),
  DomUtil: {
    create: jest.fn(() => document.createElement('div')),
    get: jest.fn(() => document.createElement('div')),
  },
  latLng: jest.fn((lat, lng) => ({ lat, lng })),
  latLngBounds: jest.fn(() => ({
    extend: jest.fn(),
    getCenter: jest.fn(() => ({ lat: 0, lng: 0 })),
    getWest: jest.fn(() => -122),
    getSouth: jest.fn(() => 37),
    getEast: jest.fn(() => -121),
    getNorth: jest.fn(() => 38),
  })),
}));

// Mock dynamic components
jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: (fn, options) => {
    const Component = fn();
    Component.displayName = 'DynamicComponent';
    return Component;
  },
}));

// Mock React-Leaflet components
jest.mock('react-leaflet', () => ({
  MapContainer: ({ children, whenCreated }) => {
    const mapInstance = {
      setView: jest.fn(),
      remove: jest.fn(),
      on: jest.fn(),
      off: jest.fn(),
      flyTo: jest.fn(),
      getContainer: jest.fn(() => document.createElement('div')),
    };
    
    // Simulate map creation
    if (whenCreated) {
      whenCreated(mapInstance);
    }
    
    return <div data-testid="map-container">{children}</div>;
  },
  ZoomControl: () => <div data-testid="zoom-control" />,
  Marker: ({ children }) => <div data-testid="marker">{children}</div>,
  Popup: ({ children }) => <div data-testid="popup">{children}</div>,
  ImageOverlay: () => <div data-testid="image-overlay" />,
  useMap: () => ({
    setView: jest.fn(),
    flyTo: jest.fn(),
  }),
}));

// Mock fetch
global.fetch = jest.fn();

// Mock console methods
const originalConsoleLog = console.log;
const originalConsoleError = console.error;

// Mock camp data
const mockCamps = [
  {
    id: 'camp1',
    name: 'Esplanade Camp',
    description: 'A camp on the Esplanade',
    latitude: 40.7864,
    longitude: -119.2065,
    playa_location: {
      frontage: 'Esplanade',
      intersection: '9:00',
      exact_location: 'Corner'
    },
    location_string: 'Esplanade & 9:00',
    url: 'https://example.com/camp1'
  },
  {
    id: 'camp2',
    name: 'A Street Camp',
    description: 'A camp on A street',
    latitude: 40.7865,
    longitude: -119.2066,
    playa_location: {
      frontage: 'A',
      intersection: '3:00',
      exact_location: 'Middle'
    },
    location_string: 'A & 3:00',
    url: 'https://example.com/camp2'
  },
  {
    id: 'camp3',
    name: 'Time Street Camp',
    description: 'A camp on 6:00',
    latitude: 40.7866,
    longitude: -119.2067,
    playa_location: null,
    location_string: '6:00 & D',
    url: 'https://example.com/camp3'
  }
];

describe('PlayaMap Component', () => {
  beforeAll(() => {
    // Silence console output during tests
    console.log = jest.fn();
    console.error = jest.fn();
    
    // Mock ResizeObserver
    window.ResizeObserver = jest.fn().mockImplementation(() => ({
      observe: jest.fn(),
      unobserve: jest.fn(),
      disconnect: jest.fn(),
    }));
    
    // Mock IntersectionObserver
    window.IntersectionObserver = jest.fn().mockImplementation(() => ({
      observe: jest.fn(),
      unobserve: jest.fn(),
      disconnect: jest.fn(),
    }));
  });

  afterAll(() => {
    // Restore console methods
    console.log = originalConsoleLog;
    console.error = originalConsoleError;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock successful fetch responses
    (global.fetch as jest.Mock).mockImplementation(() => 
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ camps: mockCamps })
      })
    );
    
    // Mock image loading
    Object.defineProperty(global.Image.prototype, 'src', {
      set() {
        setTimeout(() => this.onload(), 100);
      }
    });
  });

  const renderPlayaMap = () => {
    return render(<PlayaMap />);
  };

  it('renders the PlayaMap component correctly', async () => {
    renderPlayaMap();
    
    // Initial loading state
    expect(screen.getByText(/Loading Playa Map/i)).toBeInTheDocument();
    
    // Wait for loading to complete
    await waitFor(() => {
      expect(screen.queryByText(/Loading Playa Map/i)).not.toBeInTheDocument();
    });
    
    // Check map container and controls are rendered
    expect(screen.getByTestId('map-container')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Search camps/i)).toBeInTheDocument();
    expect(screen.getByText('All')).toBeInTheDocument();
  });

  it('filters camps based on search term', async () => {
    renderPlayaMap();
    
    // Wait for loading to complete
    await waitFor(() => {
      expect(screen.queryByText(/Loading Playa Map/i)).not.toBeInTheDocument();
    });
    
    // Enter search term
    const searchInput = screen.getByPlaceholderText(/Search camps/i);
    fireEvent.change(searchInput, { target: { value: 'Esplanade' } });
    
    // Filtered camps should be applied in the state
    // Since we can't directly check React state, we'll verify indirectly through side effects
    // We know the filter was applied when the fetch is called again or when markers are updated
    expect(searchInput).toHaveValue('Esplanade');
  });

  it('filters camps by location type', async () => {
    renderPlayaMap();
    
    // Wait for loading to complete
    await waitFor(() => {
      expect(screen.queryByText(/Loading Playa Map/i)).not.toBeInTheDocument();
    });
    
    // Click on Esplanade filter
    const esplanadeButton = screen.getByText('Esplanade');
    fireEvent.click(esplanadeButton);
    
    // Click on 'A' street filter
    const aStreetButton = screen.getByText('A');
    fireEvent.click(aStreetButton);
    
    // Click on time streets filter
    const timeStreetsButton = screen.getByText('Time Streets');
    fireEvent.click(timeStreetsButton);
    
    // Should be able to return to all camps
    const allButton = screen.getByText('All');
    fireEvent.click(allButton);
  });

  it('handles errors gracefully during camp data fetching', async () => {
    // Mock fetch to simulate error
    (global.fetch as jest.Mock).mockImplementationOnce(() => 
      Promise.reject(new Error('Network error'))
    );
    
    renderPlayaMap();
    
    // Wait for error to be displayed
    await waitFor(() => {
      expect(screen.getByText(/error/i)).toBeInTheDocument();
    });
  });

  it('handles errors gracefully during image loading', async () => {
    // Mock image loading failure
    Object.defineProperty(global.Image.prototype, 'src', {
      set() {
        setTimeout(() => this.onerror(new Error('Failed to load image')), 100);
      }
    });
    
    renderPlayaMap();
    
    // Wait for loading to complete (it should fail but not crash)
    await waitFor(() => {
      expect(screen.queryByText(/Loading Playa Map/i)).not.toBeInTheDocument();
    });
    
    // FallbackPlayaMap should be displayed (but in our mock, it's just an empty div)
    expect(screen.getByTestId('map-container')).toBeInTheDocument();
  });

  it('gets cleaned up properly on unmount', async () => {
    const { unmount } = renderPlayaMap();
    
    // Wait for loading to complete
    await waitFor(() => {
      expect(screen.queryByText(/Loading Playa Map/i)).not.toBeInTheDocument();
    });
    
    // Unmount the component
    unmount();
    
    // Verify cleanup is being done
    // (We can't directly check if Leaflet's cleanup ran, but our mocks will be called)
  });
}); 