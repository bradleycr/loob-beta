import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { VenueProfile } from '../VenueProfile';
import { renderWithProviders } from '../../test/setup';

// Mock props for VenueProfile
const mockProps = {
  offering: {
    _id: '1',
    title: 'Test Venue',
    description: 'Test Description',
    offeringType: 'venue',
    createdAt: '2023-01-01',
    tags: ['test']
  },
  onClose: jest.fn()
};

describe('VenueProfile', () => {
  it('renders without crashing', () => {
    renderWithProviders(<VenueProfile {...mockProps} />);
  });

  // Add more test cases here based on component functionality
  // Example:
  // it('responds to user interaction', async () => {
  //   const user = userEvent.setup();
  //   renderWithProviders(<VenueProfile />);
  //   const element = screen.getByRole('button');
  //   await user.click(element);
  //   expect(screen.getByText('Expected Text')).toBeInTheDocument();
  // });
});
