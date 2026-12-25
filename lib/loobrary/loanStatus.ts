// What a loan card says about a request that is still being agreed.
//
// The loan's own status stays "requested" until both people confirm the deal
// the companions worked out. Reading just that status left people looking at
// "Requested" long after they had confirmed, with no hint of who the loan was
// waiting for. This turns the negotiation into one plain line for the card.

export interface LoanCardNegotiation {
  status: string;
  borrowerConfirmed: boolean;
  lenderConfirmed: boolean;
}

export interface LoanCardStatusInput {
  /** The loan's own status ("requested", "accepted", ...). */
  loanStatus: string;
  /** The other person's name, as the card shows it. */
  counterpart: string;
  /** I am the lender (true) or the borrower (false). */
  isLender: boolean;
  /** The negotiation for this loan, when there is one. */
  negotiation?: LoanCardNegotiation | null;
}

export interface LoanCardStatus {
  /** The short label to show after "You borrow from X ·". */
  label: string;
  /** Who (or what) it is waiting for, shown right after the label. */
  waiting: string | null;
}

/**
 * Returns the label and waiting line for a pending request, or null when the
 * loan's own status is the whole story (accepted, on loan, completed, ...).
 */
export function pendingLoanCardStatus(input: LoanCardStatusInput): LoanCardStatus | null {
  const neg = input.negotiation;
  if (!neg || input.loanStatus !== 'requested') return null;
  if (neg.status === 'negotiating') {
    return { label: 'Agents talking', waiting: 'the deal is on its way to you' };
  }
  if (neg.status !== 'awaiting_confirmation') return null;
  const iConfirmed = input.isLender ? neg.lenderConfirmed : neg.borrowerConfirmed;
  const theyConfirmed = input.isLender ? neg.borrowerConfirmed : neg.lenderConfirmed;
  if (iConfirmed && theyConfirmed) {
    // Both sides are in; the loan itself has not flipped to accepted yet.
    return { label: 'Both confirmed', waiting: null };
  }
  if (iConfirmed) {
    return { label: 'You confirmed', waiting: `waiting for ${input.counterpart}` };
  }
  if (theyConfirmed) {
    return { label: `${input.counterpart} confirmed`, waiting: 'waiting for you' };
  }
  return { label: 'Waiting for both of you to confirm', waiting: null };
}
