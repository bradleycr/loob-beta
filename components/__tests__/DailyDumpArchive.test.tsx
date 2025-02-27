import { screen, fireEvent } from '@testing-library/react';
import { renderWithProviders } from '../../test/setup';
import { DailyDumpArchive } from '../DailyDumpArchive';
import { act } from 'react-dom/test-utils';

jest.mock('../GlobalStateContext', () => ({
  useGlobalState: () => ({
    userId: 'test-user',
    pseudonym: 'Test User',
  }),
}));

describe('DailyDumpArchive', () => {
  const mockProps = {
    onClose: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve([]),
      })
    ) as jest.Mock;
  });

  it('renders without crashing', async () => {
    await act(async () => {
      renderWithProviders(<DailyDumpArchive {...mockProps} />);
    });
    expect(screen.getByRole('heading', { name: /memory archive/i })).toBeInTheDocument();
  });

  it('shows search input', async () => {
    await act(async () => {
      renderWithProviders(<DailyDumpArchive {...mockProps} />);
    });
    expect(screen.getByPlaceholderText(/search your memories/i)).toBeInTheDocument();
  });

  it('shows loading state initially', async () => {
    renderWithProviders(<DailyDumpArchive {...mockProps} />);
    expect(screen.getByText(/loading your memories/i)).toBeInTheDocument();
  });

  it('calls onClose when close button is clicked', async () => {
    await act(async () => {
      renderWithProviders(<DailyDumpArchive {...mockProps} />);
    });
    const closeButton = screen.getByRole('button', { name: /close/i });
    fireEvent.click(closeButton);
    expect(mockProps.onClose).toHaveBeenCalled();
  });

  it('shows no memories message when data is empty', async () => {
    await act(async () => {
      renderWithProviders(<DailyDumpArchive {...mockProps} />);
    });
    expect(screen.getByText(/no memories found/i)).toBeInTheDocument();
  });

  // Add more test cases here based on component functionality
  // Example:
  // it('responds to user interaction', async () => {
  //   const user = userEvent.setup();
  //   renderWithProviders(<DailyDumpArchive />);
  //   const element = screen.getByRole('button');
  //   await user.click(element);
  //   expect(screen.getByText('Expected Text')).toBeInTheDocument();
  // });
});
