import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/setup';
import '@testing-library/jest-dom';
import ProfileNameEditor from '../ProfileNameEditor';

const renderEditor = (state: Record<string, unknown> = {}) =>
  renderWithProviders(<ProfileNameEditor />, {
    userId: 'user-1',
    pseudonym: 'Ada',
    email: 'ada@example.com',
    isAnonymous: false,
    ...state,
  });

describe('ProfileNameEditor', () => {
  it('shows the account email and edits the display name from the profile', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ message: 'Display name updated.', user: { pseudonym: 'Renamed' } }),
      })
    ) as jest.Mock;
    const user = userEvent.setup();
    renderEditor();

    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /edit name/i }));

    const input = screen.getByLabelText('Display name');
    expect(input).toHaveValue('Ada');
    await user.clear(input);
    await user.type(input, 'Renamed');
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/account',
        expect.objectContaining({ method: 'PATCH' })
      )
    );
    expect(await screen.findByText('Name saved.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Display name')).not.toBeInTheDocument();
  });

  it('does not offer name editing to guests', () => {
    const { container } = renderEditor({ isAnonymous: true, userId: 'anon-1' });
    expect(container).toBeEmptyDOMElement();
  });
});
