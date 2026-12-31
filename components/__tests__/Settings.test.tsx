import { screen } from '@testing-library/react';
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

  it('opens on the App section with a profile pointer and sign out', () => {
    renderSettings({ pseudonym: 'Test Explorer', email: 'explorer@example.com' });

    expect(screen.getByText('Your profile')).toBeInTheDocument();
    expect(screen.getByText(/Edit your name on Profile/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /customize avatar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign out/i })).toBeInTheDocument();
    // Profile fields moved to the Profile page.
    expect(screen.queryByLabelText('Display name')).not.toBeInTheDocument();
    expect(screen.queryByText('explorer@example.com')).not.toBeInTheDocument();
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

    // Guests see only the App sign-in prompt: no Connections tab at all.
    expect(screen.queryByRole('tab', { name: /connections/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Omi Integration')).not.toBeInTheDocument();
    expect(screen.queryByText('Telegram Integration')).not.toBeInTheDocument();
  });

  it('switches tabs with arrow keys and toggles aria-selected', async () => {
    const user = userEvent.setup();
    renderSettings({ pseudonym: 'Test Explorer', email: 'explorer@example.com' });

    const appTab = screen.getByRole('tab', { name: /app/i });
    appTab.focus();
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

  it('shows a Sign in prompt for anonymous users on the App section', () => {
    renderSettings({ isAnonymous: true, userId: 'anonymous-user' });

    expect(screen.getByText('Browsing as a guest')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
  });
});
