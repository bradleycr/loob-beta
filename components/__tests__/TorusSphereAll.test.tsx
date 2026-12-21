jest.mock('@babylonjs/core', () => require('../../test/mocks/babylonCore'));
import { render, screen, fireEvent } from '@testing-library/react';
import { renderWithProviders } from '../../test/setup';import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/setup';import '@testing-library/jest-dom';
import { renderWithProviders } from '../../test/setup';import TorusSphereAll from '../TorusSphereAll';
import { renderWithProviders } from '../../test/setup';
describe('TorusSphereAll', () => {
  it('renders without crashing', () => {
    renderWithProviders(<TorusSphereAll />);
  });

  // Add more test cases here based on component functionality
  // Example:
  // it('responds to user interaction', async () => {
  //   const user = userEvent.setup();
  //   renderWithProviders(<TorusSphereAll />);
  //   const element = screen.getByRole('button');
  //   await user.click(element);
  //   expect(screen.getByText('Expected Text')).toBeInTheDocument();
  // });
});
