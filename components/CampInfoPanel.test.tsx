import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import CampInfoPanel from './CampInfoPanel';
import { CampMarker } from './Map';

// Mock camp data for testing
const mockCamp: CampMarker = {
  id: '1',
  name: 'Test Camp',
  description: 'This is a test camp description',
  latitude: 40.786,
  longitude: -119.206,
  location_string: 'A & 3:00',
  url: 'https://example.com',
  contact_email: 'test@example.com',
  hometown: 'San Francisco',
  landmark: 'Big red tent',
  playa_location: {
    frontage: 'A',
    intersection: '3:00',
    intersection_type: 'Corner',
    dimensions: '200 x 300',
  },
  color: '#FF93A4',
};

const mockNearbyCamps: CampMarker[] = [
  {
    id: '2',
    name: 'Nearby Camp 1',
    description: 'A nearby camp',
    latitude: 40.7865,
    longitude: -119.2065,
    location_string: 'A & 3:15',
    color: '#4DFFFF',
    playa_location: {
      frontage: 'A',
      intersection: '3:15',
      intersection_type: 'Corner',
    }
  },
  {
    id: '3',
    name: 'Nearby Camp 2',
    description: 'Another nearby camp',
    latitude: 40.7855,
    longitude: -119.2055,
    location_string: 'A & 2:45',
    color: '#FFD700',
    playa_location: {
      frontage: 'A',
      intersection: '2:45',
      intersection_type: 'Corner',
    }
  }
];

// Mock categories for browsing
const mockCategories = {
  'Esplanade': [
    {
      id: '4',
      name: 'Esplanade Camp',
      description: 'Camp on Esplanade',
      latitude: 40.786,
      longitude: -119.204,
      location_string: 'Esplanade & 3:00',
      color: '#FFD700',
      playa_location: {
        frontage: 'Esplanade',
        intersection: '3:00',
        intersection_type: 'Corner',
      }
    }
  ],
  'A Street': [mockCamp, mockNearbyCamps[0], mockNearbyCamps[1]]
};

// Mock functions
const mockOnClose = jest.fn();
const mockSetActiveTab = jest.fn();
const mockOnCampSelect = jest.fn();
const mockSetBrowseCategoryView = jest.fn();
const mockSetCategoryFilter = jest.fn();
const mockGetLocationText = jest.fn().mockImplementation((camp) => camp.location_string);

describe('CampInfoPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders correctly when visible with details tab', () => {
    render(
      <CampInfoPanel
        visible={true}
        onClose={mockOnClose}
        selectedCamp={mockCamp}
        activeTab="details"
        setActiveTab={mockSetActiveTab}
        nearbyCamps={mockNearbyCamps}
        onCampSelect={mockOnCampSelect}
        browseCategoryView="streets"
        setBrowseCategoryView={mockSetBrowseCategoryView}
        categoryFilter=""
        setCategoryFilter={mockSetCategoryFilter}
        campCategories={mockCategories}
        getLocationText={mockGetLocationText}
      />
    );

    // Check if the component is rendered and visible
    const panel = screen.getByText('Test Camp');
    expect(panel).toBeInTheDocument();

    // Check if camp details are displayed
    expect(screen.getByText('This is a test camp description')).toBeInTheDocument();
    expect(screen.getByText('San Francisco')).toBeInTheDocument();
    expect(screen.getByText('Big red tent')).toBeInTheDocument();
    expect(screen.getByText('200 x 300')).toBeInTheDocument();

    // Check if buttons and actions work
    const closeButton = screen.getByRole('button', { name: /close/i });
    fireEvent.click(closeButton);
    expect(mockOnClose).toHaveBeenCalled();

    // Check if nearby camps are displayed
    expect(screen.getByText('Nearby Camps')).toBeInTheDocument();
    expect(screen.getByText('Nearby Camp 1')).toBeInTheDocument();
    expect(screen.getByText('Nearby Camp 2')).toBeInTheDocument();

    // Click on a nearby camp
    fireEvent.click(screen.getByText('Nearby Camp 1'));
    expect(mockOnCampSelect).toHaveBeenCalledWith(mockNearbyCamps[0]);
  });

  it('renders correctly with browse tab', () => {
    render(
      <CampInfoPanel
        visible={true}
        onClose={mockOnClose}
        selectedCamp={mockCamp}
        activeTab="browse"
        setActiveTab={mockSetActiveTab}
        nearbyCamps={mockNearbyCamps}
        onCampSelect={mockOnCampSelect}
        browseCategoryView="streets"
        setBrowseCategoryView={mockSetBrowseCategoryView}
        categoryFilter=""
        setCategoryFilter={mockSetCategoryFilter}
        campCategories={mockCategories}
        getLocationText={mockGetLocationText}
      />
    );

    // Check if browse view is displayed
    expect(screen.getByText('All Camps')).toBeInTheDocument();
    expect(screen.getByText('By Street')).toBeInTheDocument();
    expect(screen.getByText('A-Z')).toBeInTheDocument();

    // Check if categories are displayed
    expect(screen.getByText('Esplanade')).toBeInTheDocument();
    expect(screen.getByText('A Street')).toBeInTheDocument();
    expect(screen.getByText('Esplanade Camp')).toBeInTheDocument();

    // Test category filter
    const filterInput = screen.getByPlaceholderText('Filter camps...');
    fireEvent.change(filterInput, { target: { value: 'nearby' } });
    expect(mockSetCategoryFilter).toHaveBeenCalledWith('nearby');

    // Test category view switching
    const azButton = screen.getByRole('button', { name: 'A-Z' });
    fireEvent.click(azButton);
    expect(mockSetBrowseCategoryView).toHaveBeenCalledWith('themed');
  });

  it('is hidden when visible prop is false', () => {
    const { container } = render(
      <CampInfoPanel
        visible={false}
        onClose={mockOnClose}
        selectedCamp={mockCamp}
        activeTab="details"
        setActiveTab={mockSetActiveTab}
        nearbyCamps={mockNearbyCamps}
        onCampSelect={mockOnCampSelect}
        browseCategoryView="streets"
        setBrowseCategoryView={mockSetBrowseCategoryView}
        categoryFilter=""
        setCategoryFilter={mockSetCategoryFilter}
        campCategories={mockCategories}
        getLocationText={mockGetLocationText}
      />
    );

    // Check if the component has the correct visibility class
    const panel = container.querySelector('.camp-info-panel');
    expect(panel).not.toHaveClass('visible');
  });
}); 