'use client';

import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MapOverlay } from '../MapOverlay';
import { GlobalStateProvider, useGlobalState } from '../GlobalStateContext';
import { ModalProvider } from '../ModalContext';

// Mock the global state context
const mockGlobalState = {
  connectedLoobricates: [
    { 
      id: '1', 
      name: 'Test Lubricate', 
      type: 'community',
      description: 'A test lubricate',
      address: 'Berlin',
      tags: [],
      members: [],
      admins: [],
      dataType: 'loobricate',
      adminUsername: ''
    }
  ],
  userId: 'test-user-id',
  setActiveLoobricate: jest.fn(),
  setView: jest.fn(),
  setConnectedLoobricates: jest.fn(),
  setUserState: jest.fn(),
  clearUserState: jest.fn(),
  setActiveCompanion: jest.fn(),
  setEditingEntry: jest.fn(),
  setIsRecording: jest.fn(),
  setIsProcessing: jest.fn(),
  setTranscription: jest.fn(),
  setSessionId: jest.fn(),
  sessionId: null,
  pseudonym: null,
  email: null,
  phone: null,
  isAnonymous: false,
  loobricates: [],
  activeLoobricate: null,
  activeCompanion: null,
  hasChosenCompanion: false,
  discoveredCompanions: [],
  editingEntry: null,
  isRecording: false,
  isProcessing: false,
  transcription: null,
  view: 'Map'
};

// Mock the GlobalStateContext module
jest.mock('../GlobalStateContext', () => {
  const originalModule = jest.requireActual('../GlobalStateContext');
  return {
    ...originalModule,
    useGlobalState: () => mockGlobalState,
    GlobalStateProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>
  };
});

// Mock the modal context
jest.mock('../ModalContext', () => ({
  ...jest.requireActual('../ModalContext'),
  useModal: () => ({
    setActiveOffering: jest.fn(),
    setIsOfferingModalOpen: jest.fn()
  }),
  ModalProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>
}));

// Mock the ListingsCards component
jest.mock('../ListingsCards', () => ({
  ListingsCards: ({ listings, onListingClick }: any) => (
    <div data-testid="listings-cards">
      {listings.map((listing: any) => (
        <div key={listing.id} onClick={() => onListingClick(listing)}>
          {listing.title}
        </div>
      ))}
    </div>
  )
}));

// Mock nodes data
const mockNodes = [
  {
    id: '1',
    lat: 52.5200,
    lon: 13.4050,
    label: 'Test Venue',
    type: 'venue',
    details: 'A test venue',
    title: 'Test Venue Title',
    offeringType: 'venue',
    dataType: 'userEntry',
  },
  {
    id: '2',
    lat: 52.5200,
    lon: 13.4050,
    label: 'Test Gear',
    type: 'gear',
    details: 'A test gear',
    title: 'Test Gear Title',
    offeringType: 'gear',
    dataType: 'userEntry',
  },
  {
    id: '3',
    lat: 52.5200,
    lon: 13.4050,
    label: 'Test Talent',
    type: 'talent',
    details: 'A test talent',
    title: 'Test Talent Title',
    offeringType: 'talent',
    dataType: 'userEntry',
  },
  {
    id: '4',
    lat: 52.5200,
    lon: 13.4050,
    label: 'Test Lubricate',
    type: 'community',
    details: 'A test lubricate',
    dataType: 'loobricate',
  },
];

const defaultProps = {
  nodes: mockNodes,
  onNodeSelect: jest.fn(),
  onMoreInfo: jest.fn(),
};

const renderComponent = async (props = {}) => {
  let component;
  await act(async () => {
    component = render(
      <GlobalStateProvider>
        <ModalProvider>
          <MapOverlay {...defaultProps} {...props} />
        </ModalProvider>
      </GlobalStateProvider>
    );
  });
  return component;
};

describe('MapOverlay', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders search input with correct placeholder', () => {
    render(<MapOverlay {...defaultProps} />);
    expect(screen.getByPlaceholderText('Search venues, gear, and talent...')).toBeInTheDocument();
  });

  it('renders type filters', () => {
    render(<MapOverlay {...defaultProps} />);
    expect(screen.getByText('Venue')).toBeInTheDocument();
    expect(screen.getByText('Talent')).toBeInTheDocument();
    expect(screen.getByText('Gear')).toBeInTheDocument();
  });

  it('filters nodes based on search query', async () => {
    render(<MapOverlay {...defaultProps} />);
    
    const searchInput = screen.getByPlaceholderText('Search venues, gear, and talent...');
    fireEvent.change(searchInput, { target: { value: 'venue' } });
    
    await waitFor(() => {
      expect(screen.getByText('Test Venue Title')).toBeInTheDocument();
      expect(screen.queryByText('Test Gear Title')).not.toBeInTheDocument();
      expect(screen.queryByText('Test Talent Title')).not.toBeInTheDocument();
    });
  });

  it('filters nodes based on type selection', async () => {
    render(<MapOverlay {...defaultProps} />);
    
    fireEvent.click(screen.getByText('Venue'));
    
    await waitFor(() => {
      expect(screen.getByText('Test Venue Title')).toBeInTheDocument();
      expect(screen.queryByText('Test Gear Title')).not.toBeInTheDocument();
      expect(screen.queryByText('Test Talent Title')).not.toBeInTheDocument();
    });
  });

  it('calls onMoreInfo when listing is clicked', () => {
    render(<MapOverlay {...defaultProps} />);
    
    fireEvent.click(screen.getByText('Test Venue Title'));
    
    expect(defaultProps.onNodeSelect).toHaveBeenCalledWith(mockNodes[0]);
    expect(defaultProps.onMoreInfo).toHaveBeenCalledWith(mockNodes[0]);
  });

  it('shows empty state when no results found', async () => {
    render(<MapOverlay {...defaultProps} nodes={[]} />);
    
    expect(screen.getByText('No listings found')).toBeInTheDocument();
  });

  it('shows connected lubricates in dropdown', async () => {
    await renderComponent();
    const select = screen.getByRole('combobox');
    expect(select).toBeInTheDocument();
    expect(select).toHaveValue('');
    const options = screen.getAllByRole('option');
    expect(options.some(option => option.textContent === 'Test Lubricate')).toBeTruthy();
  });

  it('filters nodes based on search query including lubricates', async () => {
    await renderComponent();
    
    const searchInput = screen.getByPlaceholderText('Search for gear, venues, talent and lubricates...');
    await act(async () => {
      fireEvent.change(searchInput, { target: { value: 'Test Lubricate' } });
    });
    
    await waitFor(() => {
      const listingsCards = screen.getByTestId('listings-cards');
      expect(listingsCards.textContent).toContain('Test Lubricate');
    });
  });

  it('filters listings based on selected lubricate', async () => {
    await renderComponent();
    
    const select = screen.getByRole('combobox');
    await act(async () => {
      fireEvent.change(select, { target: { value: 'Test Lubricate' } });
    });
    
    await waitFor(() => {
      expect(screen.getByText('Test Venue Title')).toBeInTheDocument();
      expect(screen.getByText('Test Gear Title')).toBeInTheDocument();
      expect(screen.queryByText('Test Talent Title')).not.toBeInTheDocument();
    });
  });

  it('centers map on lubricate when selected from search', async () => {
    await renderComponent();
    
    const searchInput = screen.getByPlaceholderText('Search for gear, venues, talent and lubricates...');
    await act(async () => {
      fireEvent.change(searchInput, { target: { value: 'Test Lubricate' } });
    });
    
    await waitFor(() => {
      const listingsCards = screen.getByTestId('listings-cards');
      const lubricateElement = Array.from(listingsCards.children)
        .find(child => child.textContent === 'Test Lubricate');
      expect(lubricateElement).toBeTruthy();
      if (lubricateElement) {
        fireEvent.click(lubricateElement);
        expect(defaultProps.onNodeSelect).toHaveBeenCalledWith(mockNodes[3]);
      }
    });
  });

  it('handles touch interactions for bottom sheet', async () => {
    await renderComponent();
    
    const bottomSheet = screen.getByTestId('listings-cards').closest('.bottom-sheet');
    expect(bottomSheet).toBeTruthy();
    
    if (bottomSheet) {
      // Test touch start
      fireEvent.touchStart(bottomSheet, {
        touches: [{ clientY: 500 }]
      });
      
      // Test touch move
      fireEvent.touchMove(bottomSheet, {
        touches: [{ clientY: 400 }]
      });
      
      // Test touch end
      fireEvent.touchEnd(bottomSheet);
      
      expect(bottomSheet).toHaveClass('active');
    }
  });

  it('handles desktop drag interactions', async () => {
    // Mock window.innerWidth
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 1024
    });

    await renderComponent();
    
    const bottomSheet = screen.getByTestId('listings-cards').closest('.bottom-sheet');
    expect(bottomSheet).toBeTruthy();
    
    if (bottomSheet) {
      // Test mouse down
      fireEvent.mouseDown(bottomSheet);
      
      // Test mouse move
      fireEvent.mouseMove(window, { clientX: 300 });
      
      // Test mouse up
      fireEvent.mouseUp(window);
      
      expect(bottomSheet).toHaveClass('active');
    }
  });

  it('handles more info click for lubricates', async () => {
    await renderComponent();
    
    const searchInput = screen.getByPlaceholderText('Search for gear, venues, talent and lubricates...');
    await act(async () => {
      fireEvent.change(searchInput, { target: { value: 'Test Lubricate' } });
    });
    
    await waitFor(() => {
      const listingsCards = screen.getByTestId('listings-cards');
      const lubricateElement = Array.from(listingsCards.children)
        .find(child => child.textContent === 'Test Lubricate');
      expect(lubricateElement).toBeTruthy();
      if (lubricateElement) {
        fireEvent.click(lubricateElement);
        expect(mockGlobalState.setActiveLoobricate).toHaveBeenCalled();
        expect(mockGlobalState.setView).toHaveBeenCalledWith('LoobricateProfile');
      }
    });
  });

  it('handles more info click for offerings', async () => {
    await renderComponent();
    
    const searchInput = screen.getByPlaceholderText('Search for gear, venues, talent and lubricates...');
    await act(async () => {
      fireEvent.change(searchInput, { target: { value: 'Test Venue' } });
    });
    
    await waitFor(() => {
      const listingsCards = screen.getByTestId('listings-cards');
      const venueElement = Array.from(listingsCards.children)
        .find(child => child.textContent === 'Test Venue Title');
      expect(venueElement).toBeTruthy();
      if (venueElement) {
        fireEvent.click(venueElement);
        expect(defaultProps.onNodeSelect).toHaveBeenCalledWith(mockNodes[0]);
      }
    });
  });

  it('filters nodes based on multiple criteria', async () => {
    await renderComponent();
    
    // Select type
    await act(async () => {
      fireEvent.click(screen.getByText('Venue'));
    });
    
    // Select lubricate
    const select = screen.getByRole('combobox');
    await act(async () => {
      fireEvent.change(select, { target: { value: 'Test Lubricate' } });
    });
    
    // Add search query
    const searchInput = screen.getByPlaceholderText('Search for gear, venues, talent and lubricates...');
    await act(async () => {
      fireEvent.change(searchInput, { target: { value: 'Test Venue' } });
    });
    
    await waitFor(() => {
      const listingsCards = screen.getByTestId('listings-cards');
      expect(listingsCards.textContent).toContain('Test Venue Title');
      expect(listingsCards.textContent).not.toContain('Test Gear Title');
      expect(listingsCards.textContent).not.toContain('Test Lubricate');
      expect(listingsCards.textContent).not.toContain('Test Talent Title');
    });
  });

  it('handles empty state correctly', async () => {
    await renderComponent({
      nodes: []
    });
    
    const searchInput = screen.getByPlaceholderText('Search for gear, venues, talent and lubricates...');
    await act(async () => {
      fireEvent.change(searchInput, { target: { value: 'Test' } });
    });
    
    await waitFor(() => {
      expect(screen.getByText('No results found for your search')).toBeInTheDocument();
    });
  });
}); 