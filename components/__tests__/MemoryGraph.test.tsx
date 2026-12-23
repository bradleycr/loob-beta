import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryGraph } from '../MemoryGraph';
import { useGlobalState } from '../GlobalStateContext';
import { useKnowledgeGraph } from '../../hooks/useKnowledgeGraph';

jest.mock('../GlobalStateContext', () => ({
  useGlobalState: jest.fn(),
}));

jest.mock('../../hooks/useKnowledgeGraph', () => ({
  useKnowledgeGraph: jest.fn(),
}));

// Replace the force-graph renderers with a DOM stub that exposes the props the
// component wires up (data + node/background click handlers).
jest.mock('next/dynamic', () => () => {
  const React = require('react');
  return React.forwardRef(function ForceGraphStub(props: any, _ref: any) {
    return React.createElement(
      'div',
      {
        'data-testid': 'force-graph',
        'data-nodes': String(props.graphData?.nodes?.length ?? 0),
        'data-links': String(props.graphData?.links?.length ?? 0),
      },
      React.createElement(
        'button',
        { type: 'button', onClick: () => props.onNodeClick?.(props.graphData.nodes[0]) },
        'Click first node',
      ),
      React.createElement(
        'button',
        { type: 'button', onClick: () => props.onBackgroundClick?.() },
        'Click background',
      ),
    );
  });
});

describe('MemoryGraph', () => {
  const getMemoryConnections = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (useGlobalState as jest.Mock).mockReturnValue({
      user: { userId: 'test-user-id' },
    });
    (useKnowledgeGraph as jest.Mock).mockReturnValue({ getMemoryConnections });
  });

  it('loads the whole-user graph, counts nodes and links, and forwards node/background clicks', async () => {
    getMemoryConnections.mockResolvedValue({
      nodes: [
        { id: 'm1', content: 'Workshop plan with benches and tools', source: 'loob' },
        { id: 'm2', content: 'Voice note about repairs', source: 'omi' },
      ],
      links: [
        { source: 'm1', target: 'm2', weight: 2 },
        // Dangling links should never be drawn.
        { source: 'm1', target: 'missing', weight: 1 },
      ],
    });
    const onMemorySelect = jest.fn();

    render(<MemoryGraph userId="test-user-id" selectedMemoryId="m1" onMemorySelect={onMemorySelect} />);

    await waitFor(() => expect(screen.getByTestId('force-graph')).toBeInTheDocument());

    expect(getMemoryConnections).toHaveBeenCalledWith();
    const stats = document.querySelector('.mb-graph-stats');
    expect(stats).toHaveTextContent('2 memories');
    expect(stats).toHaveTextContent('1 link');
    expect(screen.getByTestId('force-graph')).toHaveAttribute('data-nodes', '2');
    expect(screen.getByTestId('force-graph')).toHaveAttribute('data-links', '1');

    const legend = screen.getByText(/Loob/);
    expect(legend).toBeInTheDocument();
    expect(screen.getByText(/Omi/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /click first node/i }));
    expect(onMemorySelect).toHaveBeenCalledWith('m1');

    fireEvent.click(screen.getByRole('button', { name: /click background/i }));
    expect(onMemorySelect).toHaveBeenCalledWith('');

    fireEvent.click(screen.getByRole('tab', { name: '3D' }));
    expect(screen.getByRole('tab', { name: '3D' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('tab', { name: '2D' }));
    expect(screen.getByRole('tab', { name: '2D' })).toHaveAttribute('aria-selected', 'true');
  });

  it('shows the empty mapping state when there are no memories', async () => {
    getMemoryConnections.mockResolvedValue({ nodes: [], links: [] });

    render(<MemoryGraph userId="test-user-id" />);

    expect(await screen.findByText('Nothing to map yet')).toBeInTheDocument();
    expect(screen.getByText(/brief your companions/i)).toBeInTheDocument();
    expect(screen.queryByTestId('force-graph')).not.toBeInTheDocument();
  });

  it('shows the error state and retries the connection fetch', async () => {
    getMemoryConnections
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce({
        nodes: [{ id: 'm1', content: 'Workshop plan', source: 'loob' }],
        links: [],
      });

    render(<MemoryGraph userId="test-user-id" />);

    expect(await screen.findByText('Connection map unavailable')).toBeInTheDocument();
    expect(screen.getByText(/could not map your memories right now/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));

    await waitFor(() => expect(screen.getByTestId('force-graph')).toBeInTheDocument());
    expect(getMemoryConnections).toHaveBeenCalledTimes(2);
    expect(document.querySelector('.mb-graph-stats')).toHaveTextContent('1 memory');
  });

  it('has an empty graph and makes no request when no user id is available', async () => {
    (useGlobalState as jest.Mock).mockReturnValue({ user: { userId: '' } });

    render(<MemoryGraph />);

    expect(await screen.findByText('Nothing to map yet')).toBeInTheDocument();
    expect(getMemoryConnections).not.toHaveBeenCalled();
  });
});
