import { render, screen, fireEvent } from '@testing-library/react';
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

describe('Settings', () => {
  it('renders without crashing', () => {
    renderWithProviders(<Settings />);
  });

  it('shows Omi integration section when user is not anonymous', () => {
    renderWithProviders(<Settings />, {
      preloadedState: {
        user: {
          userId: 'test-user-id',
          isAnonymous: false,
          isLoading: false,
          error: null
        }
      }
    });
    
    expect(screen.getByText('Omi Integration')).toBeInTheDocument();
    expect(screen.getByText('Link Omi Account')).toBeInTheDocument();
  });

  it('shows Telegram integration section when user is not anonymous', () => {
    renderWithProviders(<Settings />, {
      preloadedState: {
        user: {
          userId: 'test-user-id',
          isAnonymous: false,
          isLoading: false,
          error: null
        }
      }
    });
    
    expect(screen.getByText('Telegram Integration')).toBeInTheDocument();
    expect(screen.getByText('Link Telegram Account')).toBeInTheDocument();
  });

  it('opens Omi link modal when Link Omi Account button is clicked', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Settings />, {
      preloadedState: {
        user: {
          userId: 'test-user-id',
          isAnonymous: false,
          isLoading: false,
          error: null
        }
      }
    });
    
    const omiLinkButton = screen.getByText('Link Omi Account');
    await user.click(omiLinkButton);
    
    expect(screen.getByTestId('omi-account-link')).toBeInTheDocument();
  });

  it('opens Telegram link modal when Link Telegram Account button is clicked', async () => {
    // Mock the generateTelegramLinkCode function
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
    renderWithProviders(<Settings />, {
      preloadedState: {
        user: {
          userId: 'test-user-id',
          isAnonymous: false,
          isLoading: false,
          error: null
        }
      }
    });
    
    const telegramLinkButton = screen.getByText('Link Telegram Account');
    await user.click(telegramLinkButton);
    
    expect(screen.getByTestId('telegram-link-modal')).toBeInTheDocument();
  });

  it('does not show integration sections when user is anonymous', () => {
    renderWithProviders(<Settings />, {
      preloadedState: {
        user: {
          userId: 'anonymous-user',
          isAnonymous: true,
          isLoading: false,
          error: null
        }
      }
    });
    
    expect(screen.queryByText('Omi Integration')).not.toBeInTheDocument();
    expect(screen.queryByText('Telegram Integration')).not.toBeInTheDocument();
  });
});
