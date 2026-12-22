import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/setup';
import '@testing-library/jest-dom';
import { Settings } from '../Settings';

// Mock the child components
jest.mock('../OmiAccountLink', () => ({
  OmiAccountLink: ({ onClose }: { onClose: () => void }) => (
    <div data-testid="omi-account-link">
      <button onClick={onClose}>Close Mock</button>
    </div>
  )
}));

jest.mock('../TelegramLinkModal', () => ({
  TelegramLinkModal: ({ onClose }: { onClose: () => void }) => (
    <div data-testid="telegram-link-modal">
      <button onClick={onClose}>Close Mock</button>
    </div>
  )
}));

const renderSettings = (state: Record<string, unknown> = {}) =>
  renderWithProviders(
    <Settings
      isOpen={true}
      onClose={jest.fn()}
      llm="meta-llama/Llama-3.3-70B-Instruct-Turbo-Free"
    />,
    { userId: 'test-user-id', isAnonymous: false, ...state }
  );

const openGeneralSettings = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('tab', { name: /connections/i }));
};

describe('Settings', () => {
  it('renders without crashing', () => {
    renderSettings();
    expect(screen.getByText('Settings')).toBeInTheDocument();
  });

  it('opens on the Account section with display name, email and sign out', () => {
    renderSettings({ pseudonym: 'Test Explorer', email: 'explorer@example.com' });

    expect(screen.getByLabelText('Display name')).toHaveValue('Test Explorer');
    expect(screen.getByText('explorer@example.com')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign out/i })).toBeInTheDocument();
  });

  it('saves a new display name via PATCH /api/account', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ message: 'Display name updated.', user: { pseudonym: 'Renamed' } }),
      })
    ) as jest.Mock;

    const user = userEvent.setup();
    renderSettings({ pseudonym: 'Test Explorer', email: 'explorer@example.com' });

    const input = screen.getByLabelText('Display name');
    await user.clear(input);
    await user.type(input, 'Renamed');
    await user.click(screen.getByRole('button', { name: /update name/i }));

    await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(
      '/api/account',
      expect.objectContaining({ method: 'PATCH' })
    ));
    expect(await screen.findByText('Display name updated.')).toBeInTheDocument();
  });

  it('hides the not-yet-ready Omi integration section by default', async () => {
    const user = userEvent.setup();
    renderSettings();
    await openGeneralSettings(user);

    expect(screen.queryByText('Omi Integration')).not.toBeInTheDocument();
    expect(screen.queryByText('Link Omi Account')).not.toBeInTheDocument();
  });

  it('shows Telegram integration section on General Settings when user is not anonymous', async () => {
    const user = userEvent.setup();
    renderSettings();
    await openGeneralSettings(user);

    expect(screen.getByText('Telegram Integration')).toBeInTheDocument();
    expect(screen.getByText('Link Telegram Account')).toBeInTheDocument();
  });

  it('opens Telegram link modal when Link Telegram Account button is clicked', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          code: 'test-code',
          expiresAt: new Date(Date.now() + 600000).toISOString()
        }),
      })
    ) as jest.Mock;

    const user = userEvent.setup();
    renderSettings();
    await openGeneralSettings(user);

    await user.click(screen.getByText('Link Telegram Account'));

    expect(await screen.findByTestId('telegram-link-modal')).toBeInTheDocument();
  });

  it('does not show integration sections when user is anonymous', async () => {
    renderSettings({ isAnonymous: true, userId: 'anonymous-user' });

    // Guests see only the Account sign-in prompt: no Connections tab at all.
    expect(screen.queryByRole('tab', { name: /connections/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Omi Integration')).not.toBeInTheDocument();
    expect(screen.queryByText('Telegram Integration')).not.toBeInTheDocument();
  });

  it('switches tabs with arrow keys and toggles aria-selected', async () => {
    const user = userEvent.setup();
    renderSettings({ pseudonym: 'Test Explorer', email: 'explorer@example.com' });

    const accountTab = screen.getByRole('tab', { name: /account/i });
    accountTab.focus();
    await user.keyboard('{ArrowDown}');

    const connectionsTab = screen.getByRole('tab', { name: /connections/i });
    expect(connectionsTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Telegram Integration')).toBeInTheDocument();
  });

  it('closes on Escape and on overlay click', async () => {
    const onClose = jest.fn();
    renderWithProviders(
      <Settings isOpen={true} onClose={onClose} llm="meta-llama/Llama-3.3-70B-Instruct-Turbo-Free" />,
      { userId: 'test-user-id', isAnonymous: false }
    );

    const user = userEvent.setup();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);

    const dialog = screen.getByRole('dialog');
    const overlay = dialog.parentElement as HTMLElement;
    await user.click(overlay);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('shows a Sign in prompt for anonymous users on the Account section', () => {
    renderSettings({ isAnonymous: true, userId: 'anonymous-user' });

    expect(screen.getByText('Browsing as a guest')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
  });
});
