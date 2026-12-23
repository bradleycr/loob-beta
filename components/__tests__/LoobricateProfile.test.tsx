import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { LoobricateProfile } from '../LoobricateProfile';
import { renderWithProviders } from '../../test/setup';

// Mock props for LoobricateProfile
const mockProps = {
  loobricate: {
    id: '1',
    name: 'Test Loobricate',
    description: 'Test Description',
    address: 'Test Address',
    adminUsername: 'admin',
    tags: ['test'],
    type: 'community',
    members: [],
    admins: [],
    dataType: 'loobricate'
  } as any,
  onClose: jest.fn()
};

describe('LoobricateProfile', () => {
  it('renders without crashing', () => {
    renderWithProviders(<LoobricateProfile {...mockProps} />);
  });

  it('does not offer a separate password-based Admin Login', () => {
    renderWithProviders(<LoobricateProfile {...mockProps} />);
    expect(screen.queryByText(/Admin Login/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('manage-loobricate-button')).not.toBeInTheDocument();
  });

  it('lets an admin manage the Loobricate from their signed-in account', async () => {
    renderWithProviders(<LoobricateProfile {...mockProps} />, {
      userId: 'user-1',
      pseudonym: 'TestUser',
      isAnonymous: false,
      connectedLoobricates: [
        {
          id: '1',
          name: 'Test Loobricate',
          description: '',
          address: '',
          adminUsername: '',
          tags: [],
          type: 'community',
          members: ['user-1'],
          admins: ['user-1'],
          role: 'admin',
          dataType: 'loobricate',
        },
      ],
    });

    const manage = screen.getByTestId('manage-loobricate-button');
    expect(manage).toHaveTextContent('Manage Loobricate');
    fireEvent.click(manage);

    await waitFor(() => {
      expect(document.querySelector('.loobricate-admin-container')).toBeInTheDocument();
    });
    expect(document.querySelector('input[type="password"]')).toBeNull();
    expect(screen.queryByLabelText(/Admin Password/i)).not.toBeInTheDocument();
  });
});
