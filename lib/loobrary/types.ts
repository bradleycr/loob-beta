// Loobrary Graph — domain types
//
// The Loobrary is Loob's community resource graph: what people, businesses and
// communities have, what they need, and the verified history of what has
// actually changed hands. See docs/loobrary-graph.md for the full model.

export type ResourceKind = 'item' | 'space' | 'skill' | 'service';

export type IntentKind = 'need' | 'offer' | 'open_to';

export type LoanStatus =
  | 'requested' // borrower asked
  | 'accepted' // lender agreed
  | 'active' // handed over, in use
  | 'returned_pending' // borrower says it's back, waiting for lender receipt
  | 'completed' // lender confirmed receipt -> trust awarded
  | 'declined'
  | 'cancelled';

export type LoanAction =
  | 'accept'
  | 'decline'
  | 'handover'
  | 'return'
  | 'receipt'
  | 'cancel';

export interface GeoPoint {
  label?: string;
  lat?: number;
  lng?: number;
}

export interface LendingTerms {
  free?: boolean;
  deposit?: number;
  currency?: string;
  notes?: string;
}

export interface BusinessInfo {
  name: string;
  url?: string;
  description?: string;
  address?: string;
  /** What the business gets out of offering (e.g. 'Logo on community board'). */
  perk?: string;
}

export interface Proof {
  method: 'nfc' | 'qr' | 'location' | 'manual';
  tagId?: string;
  lat?: number;
  lng?: number;
}

export interface TimelineEntry {
  at: string;
  actorAgentId: string;
  action: LoanAction | 'request';
  note?: string;
  proof?: Proof;
}

export interface Agent {
  id: string;
  kind: 'person' | 'business';
  ownerId: string;
  name: string;
  description?: string;
  companionId?: string;
  communityId?: string;
  createdAt: string;
}

export interface Community {
  id: string;
  name: string;
  description?: string;
  location?: GeoPoint;
  loobricateId?: string;
  createdAt: string;
}

export interface Resource {
  id: string;
  kind: ResourceKind;
  title: string;
  description: string;
  category?: string;
  tags: string[];
  communityId?: string;
  ownerAgentId: string;
  location?: GeoPoint;
  availability?: 'available' | 'on_request' | 'unavailable';
  lendingTerms?: LendingTerms;
  business?: BusinessInfo;
  photos?: string[];
  /** Offered by the venue keeper as the venue's own gear, not a member's. */
  houseGear?: boolean;
  /** Borrowers below this personal trust level cannot start a loan. */
  minTrustLevel?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Intent {
  id: string;
  agentId: string;
  kind: IntentKind;
  text: string;
  tags: string[];
  category?: string;
  communityId?: string;
  active: boolean;
  createdAt: string;
}

export interface Loan {
  id: string;
  resourceId: string;
  resourceTitle?: string;
  resourceKind?: ResourceKind;
  lenderAgentId: string;
  borrowerAgentId: string;
  status: LoanStatus;
  note?: string;
  proof?: Proof;
  timeline: TimelineEntry[];
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

// A negotiation is the agent-to-agent conversation that happens before a loan is
// confirmed. The two Loob agents agree a proposed deal; both humans then confirm
// it inside Loob (or via the email nudge). Nothing is locked in until both do.
export type NegotiationStatus =
  | 'negotiating'
  | 'awaiting_confirmation'
  | 'confirmed'
  | 'declined'
  | 'cancelled';

export type NegotiationParty = 'borrower' | 'lender';

export interface NegotiationTerms {
  pickup: string;
  returnBy: string;
  cost: string;
  exchange?: string;
  notes?: string;
}

export type NegotiationMessageAction =
  | 'propose'
  | 'counter'
  | 'accept'
  | 'decline'
  | 'confirm';

export interface NegotiationMessage {
  id: string;
  at: string;
  senderRole: NegotiationParty;
  senderAgentId: string;
  text: string;
  /** Index-style interaction verb for the transcript header (optional for older rows). */
  action?: NegotiationMessageAction;
}

export interface Negotiation {
  id: string;
  loanId: string;
  resourceId: string;
  resourceTitle: string;
  resourceKind: ResourceKind;
  borrowerAgentId: string;
  lenderAgentId: string;
  borrowerName: string;
  lenderName: string;
  /** Companion that voiced each side, resolved from the agent or owner account. */
  borrowerCompanionId?: string;
  lenderCompanionId?: string;
  /** How many Memory Bank notes grounded each side in the generated transcript. */
  borrowerMemoryCount?: number;
  lenderMemoryCount?: number;
  status: NegotiationStatus;
  terms: NegotiationTerms;
  messages: NegotiationMessage[];
  borrowerConfirmed: boolean;
  lenderConfirmed: boolean;
  createdAt: string;
  updatedAt: string;
  confirmedAt?: string;
  declinedAt?: string;
}

export interface Match {
  score: number;
  why: string[];
  resource?: Resource;
  intent?: Intent;
  agent?: Agent;
}

export interface Nudge {
  id: string;
  kind:
    | 'share_something'
    | 'match_found'
    | 'loan_action'
    | 'level_progress'
    | 'vouch'
    | 'welcome';
  text: string;
  /** The question the companion should ask its human, when relevant. */
  ask?: string;
  data?: Record<string, any>;
}

export class LoobError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'LoobError';
    this.status = status;
    this.code = code;
  }
}
