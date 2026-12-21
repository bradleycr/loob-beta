import React from 'react';
import { screen } from '@testing-library/react';
import { ResourceUploadModal } from '../ResourceUploadModal';
import { renderWithProviders } from '../../test/setup';

// Mock GlobalStateContext
jest.mock('../GlobalStateContext', () => {
  // Stable module-level state: returning fresh objects from useGlobalState on
  // every call retriggers effects whose deps include them.
  const state = {
    userId: 'test-user-id',
    isAnonymous: false,
    connectedLoobricates: [
      { id: 'loobricate-1', name: 'Test Loobricate' }
    ],
    activeLoobricate: { id: 'loobricate-1', name: 'Test Loobricate' }
  };
  return { useGlobalState: () => state };
});

describe('ResourceUploadModal', () => {
  const mockInitialData = {
    title: '',
    description: '',
    offeringType: 'venue' as const,
    tags: [],
    loobricateId: 'loobricate-1'
  };

  const mockProps = {
    isOpen: true,
    onClose: jest.fn(),
    initialData: mockInitialData,
    onSubmit: jest.fn().mockResolvedValue(undefined)
  };

  it('renders without crashing', () => {
    renderWithProviders(
      <ResourceUploadModal 
        {...mockProps}
      />
    );
    
    // Basic assertion to check if component renders
    expect(screen.getByText(/Add Resource to LOOBRARY/i)).toBeInTheDocument();
  });

  // Add more test cases here based on component functionality
  // Example:
  // it('responds to user interaction', async () => {
  //   const user = userEvent.setup();
  //   renderWithProviders(<ResourceUploadModal {...mockProps} />);
  //   const element = screen.getByRole('button');
  //   await user.click(element);
  //   expect(screen.getByText('Expected Text')).toBeInTheDocument();
  // });
});
