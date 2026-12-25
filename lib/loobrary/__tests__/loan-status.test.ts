import { pendingLoanCardStatus } from '../loanStatus';

describe('pendingLoanCardStatus', () => {
  const base = { loanStatus: 'requested', counterpart: 'Tobi', isLender: false };

  it('says you confirmed and names who it is waiting for', () => {
    expect(
      pendingLoanCardStatus({
        ...base,
        negotiation: { status: 'awaiting_confirmation', borrowerConfirmed: true, lenderConfirmed: false },
      })
    ).toEqual({ label: 'You confirmed', waiting: 'waiting for Tobi' });
  });

  it('says the other person confirmed and that it waits for you', () => {
    expect(
      pendingLoanCardStatus({
        ...base,
        isLender: true,
        counterpart: 'Ana',
        negotiation: { status: 'awaiting_confirmation', borrowerConfirmed: true, lenderConfirmed: false },
      })
    ).toEqual({ label: 'Ana confirmed', waiting: 'waiting for you' });
  });

  it('says both confirmed when both sides are in', () => {
    expect(
      pendingLoanCardStatus({
        ...base,
        negotiation: { status: 'awaiting_confirmation', borrowerConfirmed: true, lenderConfirmed: true },
      })
    ).toEqual({ label: 'Both confirmed', waiting: null });
  });

  it('says when both still have to confirm', () => {
    expect(
      pendingLoanCardStatus({
        ...base,
        negotiation: { status: 'awaiting_confirmation', borrowerConfirmed: false, lenderConfirmed: false },
      })
    ).toEqual({ label: 'Waiting for both of you to confirm', waiting: null });
  });

  it('leaves accepted and finished loans to their own status label', () => {
    const neg = { status: 'awaiting_confirmation', borrowerConfirmed: true, lenderConfirmed: false };
    expect(pendingLoanCardStatus({ ...base, loanStatus: 'accepted', negotiation: neg })).toBeNull();
    expect(pendingLoanCardStatus({ ...base, loanStatus: 'active', negotiation: neg })).toBeNull();
    expect(pendingLoanCardStatus({ ...base, loanStatus: 'completed', negotiation: neg })).toBeNull();
  });

  it('falls back to null when there is no negotiation or it is not waiting', () => {
    expect(pendingLoanCardStatus({ ...base, negotiation: null })).toBeNull();
    expect(
      pendingLoanCardStatus({
        ...base,
        negotiation: { status: 'declined', borrowerConfirmed: false, lenderConfirmed: false },
      })
    ).toBeNull();
  });

  it('says the agents are still talking while negotiating', () => {
    expect(
      pendingLoanCardStatus({
        ...base,
        negotiation: { status: 'negotiating', borrowerConfirmed: false, lenderConfirmed: false },
      })
    ).toEqual({ label: 'Agents talking', waiting: 'the deal is on its way to you' });
  });
});
