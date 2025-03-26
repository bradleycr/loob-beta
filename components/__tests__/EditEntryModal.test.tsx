'use client';

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { EditEntryModal } from '../EditEntryModal';
import { uploadImage } from '../../lib/supabase/client';

// Mock the uploadImage function
jest.mock('../../lib/supabase/client', () => ({
  uploadImage: jest.fn()
}));

// Mock the GlobalStateContext
jest.mock('../GlobalStateContext', () => ({
  useGlobalState: () => ({
    userId: 'test-user-id'
  })
}));

describe('EditEntryModal', () => {
  const mockEntry = {
    id: 'test-id',
    title: 'Test Entry',
    description: 'Test Description',
    offeringType: 'venue',
    photos: ['https://example.com/photo1.jpg'],
    createdAt: '2023-01-01T00:00:00Z',
    status: 'available' as const,
    loobricateId: 'test-loobricate-id',
    createdBy: 'test-user-id',
    creatorPseudonym: 'TestUser'
  };

  const mockOnClose = jest.fn();
  const mockOnSubmit = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders correctly with entry data', () => {
    render(
      <EditEntryModal
        entry={mockEntry}
        onClose={mockOnClose}
        onSubmit={mockOnSubmit}
        isUpdating={false}
      />
    );

    expect(screen.getByText('Edit venue')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Test Entry')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Test Description')).toBeInTheDocument();
    
    // Use data-testid instead of display value for status select
    const statusSelect = screen.getByTestId('status-select');
    expect(statusSelect).toBeInTheDocument();
    expect(statusSelect).toHaveValue('available');
    
    expect(screen.getByText('Save Changes')).toBeInTheDocument();
    expect(screen.getByText('Cancel')).toBeInTheDocument();
  });

  test('calls onClose when close button is clicked', () => {
    render(
      <EditEntryModal
        entry={mockEntry}
        onClose={mockOnClose}
        onSubmit={mockOnSubmit}
        isUpdating={false}
      />
    );

    fireEvent.click(screen.getByText('×'));
    expect(mockOnClose).toHaveBeenCalled();
  });

  test('calls onClose when Cancel button is clicked', () => {
    render(
      <EditEntryModal
        entry={mockEntry}
        onClose={mockOnClose}
        onSubmit={mockOnSubmit}
        isUpdating={false}
      />
    );

    fireEvent.click(screen.getByText('Cancel'));
    expect(mockOnClose).toHaveBeenCalled();
  });

  test('updates form data when inputs change', () => {
    render(
      <EditEntryModal
        entry={mockEntry}
        onClose={mockOnClose}
        onSubmit={mockOnSubmit}
        isUpdating={false}
      />
    );

    const titleInput = screen.getByDisplayValue('Test Entry');
    fireEvent.change(titleInput, { target: { value: 'Updated Title' } });
    expect(titleInput).toHaveValue('Updated Title');

    const descriptionInput = screen.getByDisplayValue('Test Description');
    fireEvent.change(descriptionInput, { target: { value: 'Updated Description' } });
    expect(descriptionInput).toHaveValue('Updated Description');

    // Use data-testid instead of display value for status select
    const statusSelect = screen.getByTestId('status-select');
    fireEvent.change(statusSelect, { target: { value: 'unavailable' } });
    expect(statusSelect).toHaveValue('unavailable');
  });

  test('calls onSubmit with updated data when Save Changes is clicked', async () => {
    render(
      <EditEntryModal
        entry={mockEntry}
        onClose={mockOnClose}
        onSubmit={mockOnSubmit}
        isUpdating={false}
      />
    );

    const titleInput = screen.getByDisplayValue('Test Entry');
    fireEvent.change(titleInput, { target: { value: 'Updated Title' } });

    const descriptionInput = screen.getByDisplayValue('Test Description');
    fireEvent.change(descriptionInput, { target: { value: 'Updated Description' } });

    // Use data-testid instead of display value for status select
    const statusSelect = screen.getByTestId('status-select');
    fireEvent.change(statusSelect, { target: { value: 'unavailable' } });

    fireEvent.click(screen.getByText('Save Changes'));

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith({
        ...mockEntry,
        title: 'Updated Title',
        description: 'Updated Description',
        status: 'unavailable'
      });
    });
  });

  test('handles photo upload correctly', async () => {
    // Mock the uploadImage function to return a URL
    (uploadImage as jest.Mock).mockResolvedValue({
      url: 'https://example.com/new-photo.jpg',
      path: 'entry-photos/venue/new-photo.jpg'
    });

    render(
      <EditEntryModal
        entry={mockEntry}
        onClose={mockOnClose}
        onSubmit={mockOnSubmit}
        isUpdating={false}
      />
    );

    // Create a mock file
    const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' });
    
    // Get the file input using data-testid
    const fileInput = screen.getByTestId('photo-upload-input');
    expect(fileInput).toBeInTheDocument();
    
    Object.defineProperty(fileInput, 'files', {
      value: [file]
    });
    
    fireEvent.change(fileInput);
    
    await waitFor(() => {
      expect(uploadImage).toHaveBeenCalledWith(
        file,
        'entry-photos',
        'venue',
        'test-user-id'
      );
    });
  });

  test('disables submit button when isUpdating is true', () => {
    render(
      <EditEntryModal
        entry={mockEntry}
        onClose={mockOnClose}
        onSubmit={mockOnSubmit}
        isUpdating={true}
      />
    );

    const submitButton = screen.getByText('Updating...');
    expect(submitButton).toBeDisabled();
  });

  test('removes a photo when remove button is clicked', () => {
    const entryWithMultiplePhotos = {
      ...mockEntry,
      photos: [
        'https://example.com/photo1.jpg',
        'https://example.com/photo2.jpg'
      ]
    };

    render(
      <EditEntryModal
        entry={entryWithMultiplePhotos}
        onClose={mockOnClose}
        onSubmit={mockOnSubmit}
        isUpdating={false}
      />
    );

    // There should be two photos
    const photoItems = document.querySelectorAll('.photo-item');
    expect(photoItems.length).toBe(2);

    // Click the remove button on the first photo
    const removeButtons = document.querySelectorAll('.remove-photo');
    fireEvent.click(removeButtons[0]);

    // Now there should be only one photo
    const updatedPhotoItems = document.querySelectorAll('.photo-item');
    expect(updatedPhotoItems.length).toBe(1);
  });

  test('has correct z-index and visibility styles', () => {
    render(
      <EditEntryModal
        entry={mockEntry}
        onClose={mockOnClose}
        onSubmit={mockOnSubmit}
        isUpdating={false}
      />
    );

    const modalOverlay = document.querySelector('.modal-overlay');
    const modalContent = document.querySelector('.edit-modal');
    
    expect(modalOverlay).toHaveStyle({
      position: 'fixed',
      zIndex: '10000',
      backgroundColor: 'rgba(0, 0, 0, 0.75)'
    });
    
    expect(modalContent).toHaveStyle({
      zIndex: '10001',
      position: 'relative'
    });
  });

  test('animates visibility when mounted', async () => {
    render(
      <EditEntryModal
        entry={mockEntry}
        onClose={mockOnClose}
        onSubmit={mockOnSubmit}
        isUpdating={false}
      />
    );

    const modalOverlay = document.querySelector('.modal-overlay');
    
    // Initially opacity should be 0
    expect(modalOverlay).toHaveStyle({ opacity: '0' });
    
    // After animation delay, opacity should be 1
    await waitFor(() => {
      expect(modalOverlay).toHaveStyle({ opacity: '1' });
    });
  });
});
