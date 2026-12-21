import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { LoobricateAdminPanel } from '../LoobricateAdminPanel';
import { renderWithProviders } from '../../test/setup';

jest.mock('../GlobalStateContext', () => ({
  useGlobalState: () => ({
    userId: 'test-user',
    isAnonymous: false,
  }),
}));

describe('LoobricateAdminPanel', () => {
  it('renders without crashing', () => {
    renderWithProviders(
      <LoobricateAdminPanel
        loobricateId="loobricate-1"
        onClose={jest.fn()}
        onUpdate={jest.fn()}
      />
    );
  });
});
