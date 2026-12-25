import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import CompanionManager from '@/components/CompanionManager';

const mockState: Record<string, any> = {
  discoveredCompanions: ['logis'],
  activeCompanion: 'logis',
  pseudonym: 'tester',
  setView: jest.fn(),
};

jest.mock('@/components/GlobalStateContext', () => ({
  useGlobalState: () => mockState,
}));

jest.mock('@/components/CompanionIcon', () => ({
  CompanionIcon: ({ name }: { name: string }) => <span data-testid={`icon-${name}`} />,
}));

describe('CompanionManager', () => {
  beforeEach(() => {
    mockState.discoveredCompanions = ['logis'];
    mockState.activeCompanion = 'logis';
    mockState.setView = jest.fn();
  });

  it('shows unlocked companions as walkable and keeps the active one selected', () => {
    const onSelect = jest.fn().mockResolvedValue(undefined);
    render(<CompanionManager isOpen onClose={() => {}} onSelect={onSelect} />);

    expect(screen.getByText('Walking with you')).toBeInTheDocument();
    expect(screen.getByTestId('confirm-companion-button')).toBeDisabled();
    expect(screen.queryByTestId('locked-companion-help')).not.toBeInTheDocument();
  });

  it('explains a locked companion when tapped instead of switching to them', () => {
    const onSelect = jest.fn().mockResolvedValue(undefined);
    render(<CompanionManager isOpen onClose={() => {}} onSelect={onSelect} />);

    const lockedCard = document.querySelector('[data-locked-id="nexus"]') as HTMLElement;
    expect(lockedCard).toBeTruthy();
    // Every locked card carries its hint in the roster.
    expect(lockedCard.textContent).toMatch(/still wild|Map/i);

    fireEvent.click(lockedCard);

    const help = screen.getByTestId('locked-companion-help');
    expect(help.textContent).toContain('cannot chat');
    expect(onSelect).not.toHaveBeenCalled();
    expect(mockState.setView).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('locked-companion-open-map'));
    expect(mockState.setView).toHaveBeenCalledWith('Map');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('lets an unlocked companion be chosen and walked with', async () => {
    mockState.discoveredCompanions = ['logis', 'ash'];
    const onSelect = jest.fn().mockResolvedValue(undefined);
    const onClose = jest.fn();
    render(<CompanionManager isOpen onClose={onClose} onSelect={onSelect} />);

    fireEvent.click(document.querySelector('[data-companion-id="ash"]') as HTMLElement);
    const confirm = screen.getByTestId('confirm-companion-button');
    expect(confirm).toBeEnabled();
    expect(confirm.textContent).toContain('Walk with');

    fireEvent.click(confirm);
    await waitFor(() => expect(onSelect).toHaveBeenCalledTimes(1));
    expect(onSelect.mock.calls[0][0].id).toBe('ash');
    expect(onClose).toHaveBeenCalled();
  });
});
