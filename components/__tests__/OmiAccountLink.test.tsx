import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { OmiAccountLink } from '../OmiAccountLink';

jest.mock('../GlobalStateContext', () => ({
  useGlobalState: () => ({ user: { pseudonym: 'Ada Lovelace' } }),
}));

describe('OmiAccountLink', () => {
  it('shows the signed-in Loob username and no demo button', () => {
    render(<OmiAccountLink onClose={jest.fn()} />);
    expect(screen.getByTestId('omi-link-username')).toHaveTextContent('Ada Lovelace');
    expect(screen.queryByText(/simulate successful link/i)).not.toBeInTheDocument();
  });

  it('closes when Done is clicked', () => {
    const onClose = jest.fn();
    render(<OmiAccountLink onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: /done/i }));
    expect(onClose).toHaveBeenCalled();
  });
});
