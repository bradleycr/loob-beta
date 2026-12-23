import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CreateMemory } from '../CreateMemory';
import { useGlobalState } from '../GlobalStateContext';

jest.mock('../GlobalStateContext', () => ({
  useGlobalState: jest.fn(),
}));

jest.mock('../MemoryBank', () => ({
  MemoryBank: () => <div data-testid="memory-bank-stub" />,
}));

jest.mock('../ImmersiveAudioRecorder', () => ({
  ImmersiveAudioRecorder: () => <div data-testid="recorder-stub" />,
}));

const USER_ID = 'test-user-id';

function makeResponse(body: unknown, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    json: async () => body,
  } as unknown as Response;
}

describe('CreateMemory', () => {
  let fetchMock: jest.Mock;
  const setIsRecording = jest.fn();
  const setIsProcessing = jest.fn();
  const setTranscription = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (useGlobalState as jest.Mock).mockReturnValue({
      userId: USER_ID,
      pseudonym: 'Ada',
      isProcessing: false,
      transcription: null,
      setIsRecording,
      setIsProcessing,
      setTranscription,
    });
    fetchMock = jest.fn(async () => makeResponse({ success: true, messageId: 'mem-1' }));
    global.fetch = fetchMock as unknown as typeof fetch;
    window.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    }) as typeof window.requestAnimationFrame;
  });

  function renderSheet(props: Partial<React.ComponentProps<typeof CreateMemory>> = {}) {
    const onClose = jest.fn();
    const onDumpComplete = jest.fn();
    const view = render(
      <CreateMemory
        isOpen
        onClose={onClose}
        onDumpComplete={onDumpComplete}
        successReturnLabel="Back to memories"
        {...props}
      />,
    );
    return { ...view, onClose, onDumpComplete };
  }

  it('renders nothing when closed', () => {
    render(<CreateMemory isOpen={false} onClose={jest.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('starts empty, disables save until there is content, and supports quick starts', () => {
    renderSheet();

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /what should they know/i })).toBeInTheDocument();
    const textarea = screen.getByLabelText(/what your companions should know/i) as HTMLTextAreaElement;
    expect(textarea).toHaveValue('');

    const save = screen.getByRole('button', { name: /update companions/i });
    expect(save).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /^a plan$/i }));
    expect(textarea).toHaveValue('I’m planning ');
    expect(save).toBeEnabled();

    // Quick starts never overwrite existing text.
    fireEvent.change(textarea, { target: { value: 'Update: benches are built.' } });
    fireEvent.click(screen.getByRole('button', { name: /^an update$/i }));
    expect(textarea).toHaveValue('Update: benches are built.');
  });

  it('saves once through /api/daily-dumps, shows the return label, and finishes cleanly', async () => {
    const { onClose, onDumpComplete } = renderSheet();
    const textarea = screen.getByLabelText(/what your companions should know/i);
    const content = '  I’m planning a shared workshop on Saturday, and we need a room.  ';

    fireEvent.change(textarea, { target: { value: content } });
    fireEvent.click(screen.getByRole('button', { name: /update companions/i }));

    await waitFor(() => expect(screen.getByRole('heading', { name: /companions updated/i })).toBeInTheDocument());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/daily-dumps');
    expect(init).toMatchObject({ method: 'POST', headers: { 'Content-Type': 'application/json' } });
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      content: content.trim(),
      userId: USER_ID,
      pseudonym: 'Ada',
    });
    expect(typeof body.timestamp).toBe('string');
    expect(Number.isNaN(new Date(body.timestamp).getTime())).toBe(false);

    expect(screen.getByText(/saved to your circle/i)).toBeInTheDocument();
    const back = screen.getByRole('button', { name: /back to memories/i });
    fireEvent.click(back);
    expect(onDumpComplete).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('falls back to onClose when no completion callback is supplied', async () => {
    const { onClose } = renderSheet({ onDumpComplete: undefined });

    fireEvent.change(screen.getByLabelText(/what your companions should know/i), {
      target: { value: 'I’m looking for a drill.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /update companions/i }));

    fireEvent.click(await screen.findByRole('button', { name: /back to memories/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the draft and shows an error when saving fails', async () => {
    fetchMock.mockResolvedValueOnce(makeResponse({ error: 'Database unavailable' }, { ok: false, status: 500 }));
    renderSheet();

    const textarea = screen.getByLabelText(/what your companions should know/i);
    fireEvent.change(textarea, { target: { value: 'I’m planning a repair evening.' } });
    fireEvent.click(screen.getByRole('button', { name: /update companions/i }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/could not update your companions/i));
    expect(screen.getByRole('heading', { name: /what should they know/i })).toBeInTheDocument();
    expect(textarea).toHaveValue('I’m planning a repair evening.');
    expect(screen.getByRole('button', { name: /update companions/i })).toBeEnabled();
    expect(screen.queryByText(/companions updated/i)).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape', () => {
    const { onClose } = renderSheet();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
