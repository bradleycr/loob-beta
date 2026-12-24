import { render, screen, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Footer } from '../Footer';

describe('Footer', () => {
  const originalWidth = window.innerWidth;

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth });
  });

  it('shows attribution links on desktop', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    render(<Footer />);

    expect(screen.getByRole('link', { name: 'Visit Loob Labs' })).toHaveAttribute(
      'href',
      'https://www.seks.design/looblabs/'
    );
    expect(screen.getByRole('link', { name: 'Visit Seks Design' })).toBeInTheDocument();
  });

  it('disappears when the viewport becomes mobile', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    const { container } = render(<Footer />);
    expect(container.querySelector('footer')).not.toBeNull();

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

    expect(container.querySelector('footer')).toBeNull();
  });
});
