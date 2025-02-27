import React from 'react';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../test/setup';
import { ConfigureModal } from '../ConfigureModal';

describe('ConfigureModal', () => {
  it('renders without crashing', () => {
    renderWithProviders(<ConfigureModal isOpen={true} onClose={() => {}} />);
    expect(screen.getByTestId('configuremodal')).toBeInTheDocument();
  });

  // Add more test cases here based on component functionality
  // Example:
  // it('calls onClose when the close button is clicked', () => {
  //   const onClose = jest.fn();
  //   renderWithProviders(<ConfigureModal isOpen={true} onClose={onClose} />);
  //   fireEvent.click(screen.getByRole('button', { name: /close/i }));
  //   expect(onClose).toHaveBeenCalled();
  // });
});
