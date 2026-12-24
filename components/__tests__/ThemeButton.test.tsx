import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ThemeButton } from '../ThemeButton';

describe('ThemeButton', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('restores the saved theme and applies the dark class', () => {
    localStorage.setItem('theme', 'dark');
    render(<ThemeButton />);

    expect(document.documentElement).toHaveClass('dark');
    expect(screen.getByRole('button', { name: 'Switch to Light Mode' })).toBeInTheDocument();
  });

  it('toggles the theme, persists it, and updates the document class', () => {
    localStorage.setItem('theme', 'dark');
    render(<ThemeButton />);

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Light Mode' }));

    expect(localStorage.getItem('theme')).toBe('light');
    expect(document.documentElement).not.toHaveClass('dark');
    expect(screen.getByRole('button', { name: 'Switch to Dark Mode' })).toBeInTheDocument();
  });
});
