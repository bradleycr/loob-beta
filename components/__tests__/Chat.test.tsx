import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../test/setup';
import { Chat } from '../Chat';

// Mock GlobalStateContext
jest.mock('../GlobalStateContext', () => ({
  useGlobalState: () => ({
    activeCompanion: {
      id: 'test-companion',
      name: 'Test Companion',
      description: 'A test companion',
      avatar: '/test-avatar.png',
      prompt: 'You are a test companion',
    }
  })
}));

describe('Chat', () => {
  const mockInitialState = {
    currentView: 'chat',
    messages: [],
    setMessages: jest.fn(),
    addMessage: jest.fn(),
    clearMessages: jest.fn(),
    isProcessing: false,
    setIsProcessing: jest.fn()
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders without crashing', () => {
    renderWithProviders(<Chat />, mockInitialState);
    expect(screen.getByTestId('chat-container')).toBeInTheDocument();
  });

  it('displays the chat interface', () => {
    renderWithProviders(<Chat />, mockInitialState);
    expect(screen.getByRole('complementary')).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send/i })).toBeInTheDocument();
  });

  it('shows the selected companion name', () => {
    renderWithProviders(<Chat />, mockInitialState);
    expect(screen.getByText('Chat with Test Companion')).toBeInTheDocument();
  });

  // Add more test cases here based on component functionality
  // Example:
  // it('responds to user interaction', async () => {
  //   const user = userEvent.setup();
  //   renderWithProviders(<Chat />, mockInitialState);
  //   const element = screen.getByRole('button');
  //   await user.click(element);
  //   expect(screen.getByText('Expected Text')).toBeInTheDocument();
  // });
});
