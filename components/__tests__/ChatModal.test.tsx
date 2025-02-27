import { screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { ChatModal } from '../ChatModal';
import { renderWithProviders } from '../../test/setup';

// Mock GlobalStateContext
jest.mock('../GlobalStateContext', () => ({
  useGlobalState: () => ({
    userId: 'test-user-id',
    isAnonymous: false,
    connectedLoobricates: [
      { id: 'loobricate-1', name: 'Test Loobricate' }
    ],
    activeLoobricate: { id: 'loobricate-1', name: 'Test Loobricate' },
    activeCompanion: null,
    setActiveCompanion: jest.fn()
  })
}));

// Mock useChat from ai/react
jest.mock('ai/react', () => ({
  useChat: () => ({
    messages: [],
    input: '',
    handleInputChange: jest.fn(),
    handleSubmit: jest.fn(),
    isLoading: false,
    setMessages: jest.fn()
  })
}));

describe('ChatModal', () => {
  const mockProps = {
    onConfigureOpen: jest.fn(),
    showModal: jest.fn()
  };

  it('renders without crashing', () => {
    renderWithProviders(<ChatModal {...mockProps} />);
    // Basic assertion to check if component renders
    expect(screen.getByPlaceholderText(/Type a message/i)).toBeInTheDocument();
  });

  // Add more test cases here based on component functionality
  // Example:
  // it('responds to user interaction', async () => {
  //   const user = userEvent.setup();
  //   renderWithProviders(<ChatModal {...mockProps} />);
  //   const element = screen.getByRole('button');
  //   await user.click(element);
  //   expect(screen.getByText('Expected Text')).toBeInTheDocument();
  // });
});
