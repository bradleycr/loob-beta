import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import AboutTour from '../AboutTour';

describe('AboutTour', () => {
  it('opens on the hero and starts the click-through tour', async () => {
    const user = userEvent.setup();
    render(<AboutTour />);

    expect(screen.getByRole('heading', { name: /less friction between you and your people/i })).toBeInTheDocument();
    const signInLinks = screen.getAllByRole('link', { name: /sign in with email/i });
    expect(signInLinks.length).toBeGreaterThan(0);
    expect(signInLinks[0]).toHaveAttribute('href', '/?signin=1');

    await user.click(screen.getByRole('button', { name: /take the 60-second tour/i }));

    expect(screen.getByText(/step 1 of 6/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /pick a companion\. teach it what matters/i })).toBeInTheDocument();
  });

  it('walks all six steps with Next and arrow keys, clamping at both ends', async () => {
    const user = userEvent.setup();
    render(<AboutTour />);
    await user.click(screen.getByRole('button', { name: /take the 60-second tour/i }));

    const titles = [
      /pick a companion\. teach it what matters/i,
      /your community’s lending library/i,
      /tell your companion what the event needs/i,
      /loobricates are the communities you join/i,
      /two companions work out the loan\. you confirm/i,
      /find companions nearby, then sign in with one email/i,
    ];

    expect(screen.getByText(/step 1 of 6/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: titles[0] })).toBeInTheDocument();

    for (let index = 1; index < titles.length; index += 1) {
      await user.click(screen.getByRole('button', { name: /^next/i }));
      expect(screen.getByText(new RegExp(`step ${index + 1} of 6`, 'i'))).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: titles[index] })).toBeInTheDocument();
    }

    expect(screen.queryByRole('button', { name: /^next/i })).not.toBeInTheDocument();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByText(/step 5 of 6/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: titles[4] })).toBeInTheDocument();

    await user.keyboard('{ArrowRight}');
    expect(screen.getByText(/step 6 of 6/i)).toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByText(/step 6 of 6/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: titles[5] })).toBeInTheDocument();
  });

  it('lets visitors switch starter companions and click through to the final step', async () => {
    const user = userEvent.setup();
    render(<AboutTour />);

    await user.click(screen.getByRole('button', { name: /take the 60-second tour/i }));

    const harmoniCard = screen.getByRole('button', { name: /harmoni/i });
    expect(harmoniCard).toHaveAttribute('aria-pressed', 'false');
    await user.click(harmoniCard);
    expect(harmoniCard).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/starry moth/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /5\s*borrowing/i }));
    expect(screen.getByText(/step 5 of 6/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /two companions work out the loan\. you confirm/i })).toBeInTheDocument();
    expect(screen.getByText(/both people confirm, and either can decline/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /6\s*explore & join/i }));
    expect(screen.getByText(/step 6 of 6/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /find companions nearby, then sign in with one email/i })).toBeInTheDocument();

    const joinLink = screen.getByRole('link', { name: /join loob/i });
    expect(joinLink).toHaveAttribute('href', '/?signin=1');
  });

  it('keeps the active step tab centered in the step strip when steps change', async () => {
    const scrollTo = jest.fn();
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollTo');
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
      configurable: true,
      value: scrollTo,
    });

    try {
      const user = userEvent.setup();
      render(<AboutTour />);
      await user.click(screen.getByRole('button', { name: /take the 60-second tour/i }));
      scrollTo.mockClear();

      await user.click(screen.getByRole('button', { name: /^next/i }));

      expect(screen.getByRole('button', { name: /2\s*loobrary/i })).toHaveAttribute('aria-current', 'step');
      expect(scrollTo).toHaveBeenCalled();
    } finally {
      if (original) {
        Object.defineProperty(HTMLElement.prototype, 'scrollTo', original);
      } else {
        delete (HTMLElement.prototype as unknown as { scrollTo?: unknown }).scrollTo;
      }
    }
  });

  it('snaps the tour back to the top whenever the step changes', async () => {
    const scrollIntoView = jest.fn();
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });

    try {
      const user = userEvent.setup();
      render(<AboutTour />);

      await user.click(screen.getByRole('button', { name: /take the 60-second tour/i }));
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });

      scrollIntoView.mockClear();
      await user.click(screen.getByRole('button', { name: /^next/i }));
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });

      scrollIntoView.mockClear();
      await user.keyboard('{ArrowRight}');
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
    } finally {
      if (original) {
        Object.defineProperty(Element.prototype, 'scrollIntoView', original);
      } else {
        delete (Element.prototype as unknown as { scrollIntoView?: unknown }).scrollIntoView;
      }
    }
  });


  it('stops telling a signed-in visitor to sign in: the calls to action say Back to Loob', async () => {
    const previous = global.fetch;
    (global as any).fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ user: { id: 'acct-1', email: 'qa@example.com', isAnonymous: false } }),
      })
    );
    try {
      render(<AboutTour />);
      const back = await screen.findAllByRole('link', { name: /back to loob/i });
      expect(back.length).toBeGreaterThan(0);
      for (const link of back) expect(link).toHaveAttribute('href', '/');
      expect(screen.queryByRole('link', { name: /sign in/i })).toBeNull();
      expect(screen.queryByRole('link', { name: /join loob/i })).toBeNull();
    } finally {
      (global as any).fetch = previous;
    }
  });
});
