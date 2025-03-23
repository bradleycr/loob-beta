import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { SimeticWispControls } from '../SimeticWispControls';

describe('SimeticWispControls Component', () => {
  const mockSettings = {
    // Bloom Effect
    enableBloom: true,
    bloomStrength: 1.2,
    bloomRadius: 0.5,
    bloomThreshold: 0.4,

    // Color Settings
    volumeColor: '#4a90e2',
    surfaceColor: '#ff6b81',
    backgroundColor: '#000000',

    // Granular Controls
    flowFieldInfluence: 0.8,
    flowFieldStrength: 1.5,
    flowFieldFrequency: 0.4,
    particleSpeed: 0.3,
    particleSize: 2.0,

    // Aesthetics
    targetLerpThreshold: 0.3,
    zeroPointPrecision: 0.02,
    rotationSpeed: 0.2
  };

  const mockOnSettingsChange = jest.fn();
  const mockOnSave = jest.fn();
  const mockOnClose = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders all control sections', () => {
    render(
      <SimeticWispControls
        settings={mockSettings}
        onSettingsChange={mockOnSettingsChange}
        onSave={mockOnSave}
        onClose={mockOnClose}
      />
    );

    // Check section headings
    expect(screen.getByText('Wisp Controls')).toBeInTheDocument();
    expect(screen.getByText('Bloom Effect')).toBeInTheDocument();
    expect(screen.getByText('Color Settings')).toBeInTheDocument();
    expect(screen.getByText('Granular Controls')).toBeInTheDocument();
    expect(screen.getByText('Aesthetics')).toBeInTheDocument();
  });

  it('renders all control inputs', () => {
    render(
      <SimeticWispControls
        settings={mockSettings}
        onSettingsChange={mockOnSettingsChange}
        onSave={mockOnSave}
        onClose={mockOnClose}
      />
    );

    // Check checkbox
    expect(screen.getByLabelText('Enable Bloom')).toBeInTheDocument();
    
    // Check sliders (using labels)
    expect(screen.getByLabelText('Bloom Strength')).toBeInTheDocument();
    expect(screen.getByLabelText('Bloom Radius')).toBeInTheDocument();
    expect(screen.getByLabelText('Field Influence')).toBeInTheDocument();
    expect(screen.getByLabelText('Rotation')).toBeInTheDocument();
    
    // Check color pickers
    const colorInputs = screen.getAllByRole('presentation');
    expect(colorInputs.length).toBe(3); // volumeColor, surfaceColor, backgroundColor
  });

  it('calls onSettingsChange when inputs change', () => {
    render(
      <SimeticWispControls
        settings={mockSettings}
        onSettingsChange={mockOnSettingsChange}
        onSave={mockOnSave}
        onClose={mockOnClose}
      />
    );
    
    // Test checkbox change
    const checkbox = screen.getByLabelText('Enable Bloom');
    fireEvent.click(checkbox);
    expect(mockOnSettingsChange).toHaveBeenCalledWith({
      ...mockSettings,
      enableBloom: false
    });
    
    // Test slider change
    const bloomStrengthSlider = screen.getByLabelText('Bloom Strength');
    fireEvent.change(bloomStrengthSlider, { target: { value: "2.5" } });
    expect(mockOnSettingsChange).toHaveBeenCalledWith({
      ...mockSettings,
      bloomStrength: 2.5
    });
  });

  it('calls onSave when save button is clicked', () => {
    render(
      <SimeticWispControls
        settings={mockSettings}
        onSettingsChange={mockOnSettingsChange}
        onSave={mockOnSave}
        onClose={mockOnClose}
      />
    );
    
    const saveButton = screen.getByText('Save');
    fireEvent.click(saveButton);
    expect(mockOnSave).toHaveBeenCalled();
  });

  it('calls onClose when close button is clicked', () => {
    render(
      <SimeticWispControls
        settings={mockSettings}
        onSettingsChange={mockOnSettingsChange}
        onSave={mockOnSave}
        onClose={mockOnClose}
      />
    );
    
    const closeButton = screen.getByLabelText('Close controls');
    fireEvent.click(closeButton);
    expect(mockOnClose).toHaveBeenCalled();
  });
}); 