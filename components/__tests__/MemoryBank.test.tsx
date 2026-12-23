import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryBank } from '../MemoryBank';
import { useGlobalState } from '../GlobalStateContext';

jest.mock('../GlobalStateContext', () => ({
  useGlobalState: jest.fn(),
}));

jest.mock('@/lib/featureFlags', () => ({
  FEATURES: { omiIntegration: true, guestAccess: false },
}));

// The graph canvas is validated separately; here the archive just needs a
// deterministic node-select hook to exercise its graph side panel.
jest.mock('../MemoryGraph', () => {
  const React = require('react');
  return {
    MemoryGraph: (props: any) =>
      React.createElement(
        'div',
        { 'data-testid': 'memory-graph' },
        React.createElement(
          'button',
          { type: 'button', onClick: () => props.onMemorySelect?.('m1') },
          'Select first node',
        ),
      ),
  };
});

// CreateMemory is lazy-loaded in the archive. A lightweight stub verifies the
// handoff without pulling audio recording into this suite.
jest.mock('next/dynamic', () => () => {
  const React = require('react');
  return function DynamicStub(props: any) {
    return props.isOpen
      ? React.createElement('div', { 'data-testid': 'create-memory-sheet' }, 'Create memory sheet')
      : null;
  };
});

const USER_ID = 'test-user-id';
const LONG_CONTENT =
  'Planning a shared workshop run like a neighbourhood tool library. ' +
  'We need a room, a few benches, and a rota so people can borrow the soldering irons and bring broken lamps back to life. ' +
  'This needs to be easy to join for anyone on the street, with clear opening hours, a small sign-up sheet, and a shelf for donated parts. ' +
  'Let us keep the first session simple and see who turns up, then grow it around what people actually bring through the door.';

function makeResponse(body: unknown, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    json: async () => body,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  } as unknown as Response;
}

function makeMemories() {
  const today = new Date();
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  return [
    {
      id: 'm1',
      content: LONG_CONTENT,
      createdAt: today.toISOString(),
      pseudonym: 'Ada',
      analysis: {
        mood: 'focused',
        topics: ['workshop', 'tools'],
        actionItems: ['Book the room'],
      },
      metadata: { source: 'loob', version: '1.0', hasEmbedding: true },
    },
    {
      id: 'm2',
      content: 'Voice note about the tool library and weekend repairs.',
      createdAt: yesterday.toISOString(),
      pseudonym: 'Ada',
      analysis: { topics: ['repairs'] },
      metadata: { source: 'omi', version: '1.0', hasEmbedding: false },
    },
    // Malformed records must never reach the UI.
    {
      id: 'bad',
      content: '   ',
      createdAt: today.toISOString(),
      metadata: { source: 'loob' },
    },
  ];
}

describe('MemoryBank', () => {
  let fetchMock: jest.Mock;
  let memories: any[];

  beforeEach(() => {
    jest.clearAllMocks();
    memories = makeMemories();
    (useGlobalState as jest.Mock).mockReturnValue({
      user: { userId: USER_ID },
    });

    fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === 'DELETE') {
        return makeResponse({ success: true, id: new URL(url, 'http://localhost').searchParams.get('id') });
      }
      return makeResponse(memories);
    });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  function renderBank() {
    const onClose = jest.fn();
    const view = render(<MemoryBank onClose={onClose} />);
    return { ...view, onClose };
  }

  it('loads memories, filters malformed records, and renders grouped cards with topics and next steps', async () => {
    renderBank();

    expect(screen.getByRole('heading', { name: /memory archive/i })).toBeInTheDocument();
    expect(await screen.findByText(LONG_CONTENT)).toBeInTheDocument();
    expect(screen.queryByText('   ')).not.toBeInTheDocument();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(String(fetchMock.mock.calls[0][0])).toContain(`/api/memories?userId=${USER_ID}`);
    expect(document.querySelector('.mb-count')).toHaveTextContent('2');

    const todaySection = screen.getByRole('region', { name: 'Today' });
    expect(within(todaySection).getByText('workshop')).toBeInTheDocument();
    expect(within(todaySection).getByText('Book the room')).toBeInTheDocument();
    expect(within(todaySection).getByText('Loob')).toBeInTheDocument();
    expect(within(todaySection).getByText('focused')).toBeInTheDocument();

    const yesterdaySection = screen.getByRole('region', { name: 'Yesterday' });
    expect(within(yesterdaySection).getByText('Voice note about the tool library and weekend repairs.')).toBeInTheDocument();
    expect(within(yesterdaySection).getByText('Omi')).toBeInTheDocument();

    // Long memories can be expanded and collapsed.
    const expand = screen.getByRole('button', { name: /show more/i });
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    expect(document.querySelector('.mb-card-body')).toHaveClass('is-clamped');
    fireEvent.click(expand);
    expect(screen.getByRole('button', { name: /show less/i })).toHaveAttribute('aria-expanded', 'true');
    expect(document.querySelector('.mb-card-body')).not.toHaveClass('is-clamped');
  });

  it('searches content, topics, and action items, and can clear the search', async () => {
    renderBank();
    await screen.findByText(LONG_CONTENT);

    const search = screen.getByRole('textbox', { name: /search memories/i });

    fireEvent.change(search, { target: { value: 'weekend repairs' } });
    expect(screen.getByText('Voice note about the tool library and weekend repairs.')).toBeInTheDocument();
    expect(screen.queryByText(LONG_CONTENT)).not.toBeInTheDocument();
    expect(document.querySelector('.mb-count')).toHaveTextContent('1 of 2');

    fireEvent.click(screen.getByRole('button', { name: /clear search/i }));
    expect(screen.getByText(LONG_CONTENT)).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'book the room' } });
    expect(screen.getByText(LONG_CONTENT)).toBeInTheDocument();
    expect(screen.queryByText(/Voice note about the tool library/)).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'nothing like this' } });
    expect(screen.getByText('No matches')).toBeInTheDocument();
    expect(screen.getByText(/Nothing in your memory bank matches/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /clear filters/i }));
    expect(screen.getByText(LONG_CONTENT)).toBeInTheDocument();
    expect(search).toHaveValue('');
  });

  it('filters by source (All / Loob / Omi)', async () => {
    renderBank();
    await screen.findByText(LONG_CONTENT);

    const sourceTabs = screen.getByRole('tablist', { name: /memory source/i });

    fireEvent.click(within(sourceTabs).getByRole('tab', { name: 'Loob' }));
    expect(screen.getByText(LONG_CONTENT)).toBeInTheDocument();
    expect(screen.queryByText(/Voice note about the tool library/)).not.toBeInTheDocument();

    fireEvent.click(within(sourceTabs).getByRole('tab', { name: 'Omi' }));
    expect(screen.queryByText(LONG_CONTENT)).not.toBeInTheDocument();
    expect(screen.getByText(/Voice note about the tool library/)).toBeInTheDocument();

    fireEvent.click(within(sourceTabs).getByRole('tab', { name: 'All' }));
    expect(screen.getByText(LONG_CONTENT)).toBeInTheDocument();
    expect(screen.getByText(/Voice note about the tool library/)).toBeInTheDocument();
  });

  it('deletes a memory only after confirmation and scopes the request to the signed-in user', async () => {
    renderBank();
    await screen.findByText(LONG_CONTENT);

    const deleteButtons = screen.getAllByRole('button', { name: /remove memory from/i });
    fireEvent.click(deleteButtons[0]);

    const confirm = screen.getByRole('group', { name: /confirm memory removal/i });
    expect(within(confirm).getByText(/remove this memory for good/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining('?id=m1'), expect.anything());

    // Keep dismisses without calling the API.
    fireEvent.click(within(confirm).getByRole('button', { name: /keep/i }));
    expect(screen.queryByRole('group', { name: /confirm memory removal/i })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining('?id='), expect.anything());

    fireEvent.click(screen.getAllByRole('button', { name: /remove memory from/i })[0]);
    fireEvent.click(
      within(screen.getByRole('group', { name: /confirm memory removal/i })).getByRole('button', {
        name: /^remove$/i,
      }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/memories?id=m1&userId=${USER_ID}`,
        expect.objectContaining({ method: 'DELETE' }),
      );
    });
    await waitFor(() => expect(screen.queryByText(LONG_CONTENT)).not.toBeInTheDocument());
    expect(document.querySelector('.mb-count')).toHaveTextContent('1');
  });

  it('keeps the memory and shows an error when deletion fails', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        return makeResponse({ error: 'Nope' }, { ok: false, status: 500 });
      }
      return makeResponse(memories);
    });

    renderBank();
    await screen.findByText(LONG_CONTENT);

    fireEvent.click(screen.getAllByRole('button', { name: /remove memory from/i })[0]);
    fireEvent.click(
      within(screen.getByRole('group', { name: /confirm memory removal/i })).getByRole('button', {
        name: /^remove$/i,
      }),
    );

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/could not remove that memory/i));
    expect(screen.getByText(LONG_CONTENT)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/memories?id=m1&userId=${USER_ID}`,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('shows a focused empty state without dead toolbar controls and opens the brief sheet', async () => {
    memories = [];
    const { onClose } = renderBank();

    expect(await screen.findByText('No memories yet')).toBeInTheDocument();
    expect(screen.getByText(/share a brief/i)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /search memories/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tablist', { name: /memory view/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tablist', { name: /memory source/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /brief your companions/i }));
    expect(screen.getByTestId('create-memory-sheet')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /close memory bank/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows the initial error state and recovers on retry', async () => {
    fetchMock.mockImplementationOnce(async () => makeResponse('Server down', { ok: false, status: 500 }));

    renderBank();

    expect(await screen.findByText('Your memory bank is out of reach')).toBeInTheDocument();
    expect(screen.getByText(/we could not load your memories/i)).toBeInTheDocument();
    expect(screen.queryByText('No memories yet')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText(LONG_CONTENT)).toBeInTheDocument();
    expect(screen.queryByText('Your memory bank is out of reach')).not.toBeInTheDocument();
  });

  it('switches to the graph view and reads/deletes the selected memory in the side panel', async () => {
    renderBank();
    await screen.findByText(LONG_CONTENT);

    fireEvent.click(screen.getByRole('tab', { name: 'Graph' }));
    expect(screen.getByTestId('memory-graph')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /select first node/i }));
    const detail = screen.getByRole('complementary', { name: /selected memory/i });
    expect(within(detail).getByText('Selected memory')).toBeInTheDocument();
    expect(within(detail).getByText(LONG_CONTENT)).toBeInTheDocument();
    expect(within(detail).getByText('Book the room')).toBeInTheDocument();

    fireEvent.click(within(detail).getByRole('button', { name: /clear selected memory/i }));
    expect(screen.getByText('Tap a node')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /select first node/i }));
    const selectedDetail = screen.getByRole('complementary', { name: /selected memory/i });
    fireEvent.click(within(selectedDetail).getByRole('button', { name: /remove memory/i }));
    fireEvent.click(
      within(screen.getByRole('group', { name: /confirm memory removal/i })).getByRole('button', {
        name: /^remove$/i,
      }),
    );

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/memories?id=m1&userId=${USER_ID}`,
        expect.objectContaining({ method: 'DELETE' }),
      ),
    );
    await waitFor(() => expect(screen.getByText('Tap a node')).toBeInTheDocument());
  });
});
