'use client';

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Map } from '../Map';
import { GlobalStateProvider } from '../GlobalStateContext';
import { ModalProvider } from '../ModalContext';

// Mock maplibre-gl
jest.mock('maplibre-gl', () => ({
  Map: jest.fn(() => ({
    on: jest.fn(),
    remove: jest.fn(),
    addControl: jest.fn(),
    dragPan: { enable: jest.fn() },
    touchZoomRotate: { enable: jest.fn() },
    once: jest.fn(),
  })),
  NavigationControl: jest.fn(),
  Marker: jest.fn(() => ({
    setLngLat: jest.fn().mockReturnThis(),
    addTo: jest.fn().mockReturnThis(),
    remove: jest.fn(),
  })),
}));

// Mock the fetch function
global.fetch = jest.fn(() =>
  Promise.resolve({
    json: () => Promise.resolve({ data: [] }),
    ok: true,
  })
) as jest.Mock;

describe('Map', () => {
  const setup = async () => {
    let component;
    await act(async () => {
      component = render(
        <GlobalStateProvider>
          <ModalProvider>
            <Map />
          </ModalProvider>
        </GlobalStateProvider>
      );
    });
    return component;
  };

  beforeEach(() => {
    // Mock window.innerWidth
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 1024,
    });

    // Mock geolocation
    const mockGeolocation = {
      getCurrentPosition: jest.fn().mockImplementation(success => 
        success({
          coords: {
            latitude: 52.52,
            longitude: 13.405,
          },
        })
      ),
      watchPosition: jest.fn(),
    };

    Object.defineProperty(global, 'navigator', {
      value: {
        ...navigator,
        geolocation: mockGeolocation,
      },
      configurable: true,
    });

    // Clear all mocks
    jest.clearAllMocks();
  });

  it('renders without crashing', async () => {
    await setup();
    expect(screen.getByTestId('map-container')).toBeInTheDocument();
  });

  it('initializes map with correct settings', async () => {
    await setup();
    const mapContainer = screen.getByTestId('map-container');
    expect(mapContainer).toHaveClass('map-container');
  });

  // Add more tests as needed for specific map functionality
});
