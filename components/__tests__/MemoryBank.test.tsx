import { render, screen } from '@testing-library/react';
import { MemoryBank } from '../MemoryBank';
import { useGlobalState } from '../GlobalStateContext';

// Mock the global state
jest.mock('../GlobalStateContext', () => ({
  useGlobalState: jest.fn()
}));

describe('MemoryBank', () => {
  beforeEach(() => {
    // Mock global state values
    (useGlobalState as jest.Mock).mockReturnValue({
      user: { userId: 'test-user-id' },
    });
  });

  it('renders without crashing', () => {
    render(<MemoryBank onClose={() => {}} />);
    expect(screen.getByText(/Memory Archive/i)).toBeInTheDocument();
  });
});
