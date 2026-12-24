import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Toggle } from '../Toggle';

describe('Toggle', () => {
  it('reflects the enabled state and renders its label', () => {
    render(<Toggle enabled={false} label="Companion voice" onChange={jest.fn()} />);

    expect(screen.getByText('Companion voice')).toBeInTheDocument();
    expect(screen.getByRole('checkbox')).not.toBeChecked();

    const { rerender } = render(<Toggle enabled={true} label="Companion voice" onChange={jest.fn()} />);
    expect(screen.getAllByRole('checkbox')[1]).toBeChecked();

    rerender(<Toggle enabled={false} label="Companion voice" onChange={jest.fn()} />);
    expect(screen.getAllByRole('checkbox')[0]).not.toBeChecked();
  });

  it('calls onChange when the switch is clicked', () => {
    const onChange = jest.fn();
    render(<Toggle enabled={false} label="Sound" onChange={onChange} />);

    fireEvent.click(screen.getByRole('checkbox'));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
