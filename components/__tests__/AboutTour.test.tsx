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

    expect(screen.getByText(/step 1 of 8/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /pick a companion to start with/i })).toBeInTheDocument();
  });

  it('walks all eight steps with Next and arrow keys, clamping at both ends', async () => {
    const user = userEvent.setup();
    render(<AboutTour />);
    await user.click(screen.getByRole('button', { name: /take the 60-second tour/i }));

    const titles = [
      /pick a companion to start with/i,
      /what your companion knows about you lives here/i,
      /your community’s lending library/i,
      /tell your companion what the event needs/i,
      /loobricates are the communities you join/i,
      /two companions work out the loan, then you confirm it/i,
      /the map shows which companions are nearby/i,
      /signing in takes one email/i,
    ];

    expect(screen.getByText(/step 1 of 8/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: titles[0] })).toBeInTheDocument();

    for (let index = 1; index < titles.length; index += 1) {
      await user.click(screen.getByRole('button', { name: /^next/i }));
      expect(screen.getByText(new RegExp(`step ${index + 1} of 8`, 'i'))).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: titles[index] })).toBeInTheDocument();
    }

    expect(screen.queryByRole('button', { name: /^next/i })).not.toBeInTheDocument();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByText(/step 7 of 8/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: titles[6] })).toBeInTheDocument();

    await user.keyboard('{ArrowRight}');
    expect(screen.getByText(/step 8 of 8/i)).toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByText(/step 8 of 8/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: titles[7] })).toBeInTheDocument();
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

    await user.click(screen.getByRole('button', { name: /6\s*borrowing/i }));
    expect(screen.getByText(/step 6 of 8/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /two companions work out the loan, then you confirm it/i })).toBeInTheDocument();
    expect(screen.getByText(/both humans confirm before a loan is accepted/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /8\s*join/i }));
    expect(screen.getByText(/step 8 of 8/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /signing in takes one email/i })).toBeInTheDocument();

    const joinLink = screen.getByRole('link', { name: /join loob/i });
    expect(joinLink).toHaveAttribute('href', '/?signin=1');
    expect(screen.getByRole('link', { name: /continue to loob/i })).toHaveAttribute('href', '/?signin=1');
  });
});
