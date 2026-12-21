import { render, screen, fireEvent } from '@testing-library/react';
import { renderWithProviders } from '../../test/setup';import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/setup';import '@testing-library/jest-dom';
import { renderWithProviders } from '../../test/setup';import DatasetCapture from '../DatasetCapture';
import { renderWithProviders } from '../../test/setup';
describe('DatasetCapture', () => {
  it('renders without crashing', () => {
    renderWithProviders(<DatasetCapture onStatusChange={jest.fn()} onSaveComplete={jest.fn()} />);
  });

  // Add more test cases here based on component functionality
  // Example:
  // it('responds to user interaction', async () => {
  //   const user = userEvent.setup();
  //   renderWithProviders(<DatasetCapture onStatusChange={jest.fn()} onSaveComplete={jest.fn()} />);
  //   const element = screen.getByRole('button');
  //   await user.click(element);
  //   expect(screen.getByText('Expected Text')).toBeInTheDocument();
  // });
});
