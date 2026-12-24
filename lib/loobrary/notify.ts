// Loobrary — email nudges from a member's Loob agent.
//
// When two agents have agreed a proposed loan, both humans need to confirm it.
// The chat stays the source of truth; email is the nudge that brings someone
// back. Sending is best-effort: a Resend domain that has not been verified yet
// must never block the negotiation itself.

import { getCollection } from '../db';
import { sendEmail } from '../emailUtils';
import { getAgent } from './engine';
import type { Negotiation } from './types';

function esc(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function appUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL || process.env.LOOB_APP_URL;
  if (explicit) return explicit.replace(/\/+$/, '');
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return 'http://localhost:3000';
}

export function negotiationLink(negotiationId: string): string {
  return `${appUrl()}/?view=Loobrary&negotiation=${encodeURIComponent(negotiationId)}`;
}

function termsRows(neg: Negotiation): string {
  const rows: [string, string | undefined][] = [
    ['Pickup', neg.terms.pickup],
    ['Return', neg.terms.returnBy],
    ['Cost', neg.terms.cost],
    ['Exchange', neg.terms.exchange],
    ['Terms', neg.terms.notes],
  ];
  return rows
    .filter(([, v]) => Boolean(v))
    .map(
      ([label, value]) =>
        `<tr><td style="padding:6px 14px 6px 0;color:rgba(255,255,255,0.55);vertical-align:top;white-space:nowrap;">${esc(
          label
        )}</td><td style="padding:6px 0;color:#fff;">${esc(value as string)}</td></tr>`
    )
    .join('');
}

export function negotiationEmailTemplate(
  neg: Negotiation,
  recipientAgentId: string,
  kind: 'proposed' | 'reminder'
): { subject: string; html: string } {
  const recipientIsBorrower = recipientAgentId === neg.borrowerAgentId;
  const recipientName = recipientIsBorrower ? neg.borrowerName : neg.lenderName;
  const otherName = recipientIsBorrower ? neg.lenderName : neg.borrowerName;
  const link = negotiationLink(neg.id);
  const subject =
    kind === 'reminder'
      ? `Waiting on your confirmation: “${neg.resourceTitle}”`
      : `Your Loob agent has a proposed loan: “${neg.resourceTitle}”`;
  const intro =
    kind === 'reminder'
      ? `The other side has confirmed. Your Loob agent's proposed loan for <strong>${esc(
          neg.resourceTitle
        )}</strong> just needs your nod.`
      : `Your Loob agent finished a chat with ${esc(otherName)}'s agent and agreed a proposed loan for <strong>${esc(
          neg.resourceTitle
        )}</strong>.`;

  const html = `
  <!DOCTYPE html>
  <html>
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Confirm your loan</title></head>
  <body style="margin:0;padding:0;background:#0f0f0f;font-family:'Comfortaa','Nunito','Quicksand',Arial,sans-serif;">
    <div style="max-width:600px;margin:0 auto;padding:20px;">
      <div style="background:linear-gradient(-45deg,#ffb88c,#ff9a9e,#fad0c4,#ffd1ff);padding:24px;border-radius:14px 14px 0 0;">
        <p style="margin:0 0 4px;color:#1a1a1a;opacity:.7;font-size:12px;letter-spacing:.08em;text-transform:uppercase;">Loob · Loobrary</p>
        <h1 style="margin:0;color:#1a1a1a;font-size:24px;font-weight:900;">Your agent needs a nod</h1>
      </div>
      <div style="background:#1a1a1a;padding:24px;border-radius:0 0 14px 14px;color:#fff;">
        <p style="margin:0 0 14px;line-height:1.6;">Hey ${esc(recipientName)},</p>
        <p style="margin:0 0 16px;line-height:1.6;color:rgba(255,255,255,.85);">${intro}</p>

        <h2 style="margin:18px 0 8px;font-size:16px;color:#fff;">Proposed deal</h2>
        <table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;font-size:14px;line-height:1.5;background:#22222a;border-radius:10px;padding:12px;">
          <tbody>${termsRows(neg)}</tbody>
        </table>

        <p style="margin:16px 0 8px;line-height:1.6;font-size:13px;color:rgba(255,255,255,.65);">
          The deal only takes effect when both ${esc(neg.borrowerName)} and ${esc(neg.lenderName)} confirm it.
        </p>

        <div style="text-align:center;margin:24px 0 8px;">
          <a href="${link}" style="display:inline-block;background:linear-gradient(-45deg,#ffb88c,#ff9a9e,#fad0c4,#ffd1ff);color:#1a1a1a;text-decoration:none;padding:13px 28px;border-radius:50px;font-weight:700;font-size:15px;">Read the chat &amp; confirm</a>
        </div>
        <p style="margin:12px 0 0;word-break:break-all;font-size:12px;color:rgba(255,255,255,.45);">${esc(link)}</p>

        <p style="margin:24px 0 0;line-height:1.6;color:rgba(255,255,255,.75);">From your Loob agent</p>
      </div>
      <p style="text-align:center;color:rgba(255,255,255,.35);font-size:12px;margin:14px 0 0;">You are getting this because your Loob agent negotiated a loan on your behalf.</p>
    </div>
  </body>
  </html>`;

  return { subject, html };
}

async function ownerEmailsByAgent(agentIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  let users: any[] = [];
  try {
    const col = await getCollection('usersandloobricates');
    users = await col.find({}).toArray();
  } catch (err: any) {
    console.warn('[loobrary] could not read users for negotiation email:', err?.message || err);
    return out;
  }

  for (const agentId of agentIds) {
    let ownerId = '';
    try {
      ownerId = getAgent(agentId).ownerId;
    } catch {
      continue;
    }
    if (!ownerId || ownerId.startsWith('local:')) continue;
    const user = users.find(
      (u) => u && (u._id === ownerId || u.id === ownerId || u.userId === ownerId)
    );
    const email = user && typeof user.email === 'string' ? user.email.trim() : '';
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) out.set(agentId, email);
  }
  return out;
}

export interface NotifyResult {
  attempted: number;
  sent: number;
}

/**
 * Email the relevant humans about a negotiation. In tests nothing is sent, and
 * when Resend is not configured the graph still works (nudges stay in-app).
 */
export async function notifyNegotiation(
  neg: Negotiation,
  kind: 'proposed' | 'reminder',
  recipientAgentId?: string
): Promise<NotifyResult> {
  const result: NotifyResult = { attempted: 0, sent: 0 };
  if (process.env.NODE_ENV === 'test') return result;
  if (!process.env.RESEND_API_KEY) return result;

  let recipients: string[];
  if (kind === 'reminder') {
    recipients = recipientAgentId
      ? [recipientAgentId]
      : [
          neg.borrowerConfirmed ? null : neg.borrowerAgentId,
          neg.lenderConfirmed ? null : neg.lenderAgentId,
        ].filter(Boolean) as string[];
  } else {
    recipients = recipientAgentId
      ? [recipientAgentId]
      : [neg.borrowerAgentId, neg.lenderAgentId];
  }

  const emails = await ownerEmailsByAgent(recipients);
  for (const agentId of recipients) {
    const to = emails.get(agentId);
    if (!to) continue;
    const { subject, html } = negotiationEmailTemplate(neg, agentId, kind);
    result.attempted += 1;
    try {
      await sendEmail({ to, subject, html });
      result.sent += 1;
    } catch (err: any) {
      // Unverified sending domains can reject arbitrary recipients; never fail the chat.
      console.warn('[loobrary] negotiation email not sent:', err?.message || err);
    }
  }
  return result;
}


export interface HostEventDigestProposal {
  needId: string;
  needName: string;
  negotiation: Negotiation;
}

/** One batched email for a host briefing, instead of one email per deal. */
export async function notifyHostEventDigest(input: {
  eventName: string;
  agentId: string;
  proposals: HostEventDigestProposal[];
  unmatched?: string[];
}): Promise<NotifyResult> {
  const result: NotifyResult = { attempted: 0, sent: 0 };
  if (process.env.NODE_ENV === 'test') return result;
  if (!process.env.RESEND_API_KEY) return result;
  const emails = await ownerEmailsByAgent([input.agentId]);
  const to = emails.get(input.agentId);
  if (!to) return result;

  const eventName = esc(input.eventName || 'your event');
  const count = input.proposals.length;
  const unmatched = (input.unmatched || []).filter(Boolean);
  const subject =
    count > 0
      ? `${count} proposed deal${count === 1 ? '' : 's'} for “${input.eventName}” — your green light`
      : `Your host agent is sourcing “${input.eventName}”`;

  const proposalRows = input.proposals
    .map(({ needName, negotiation }) => {
      const link = negotiationLink(negotiation.id);
      const terms = [
        negotiation.terms?.cost ? `Cost: ${esc(negotiation.terms.cost)}` : '',
        negotiation.terms?.pickup ? `Pickup: ${esc(negotiation.terms.pickup)}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      return `<div style="background:#22222a;border-radius:10px;padding:12px 14px;margin:0 0 10px;">
        <p style="margin:0 0 3px;color:#9fe8d4;font-size:11px;letter-spacing:.08em;text-transform:uppercase;">${esc(
          needName
        )}</p>
        <p style="margin:0 0 4px;color:#fff;font-size:15px;font-weight:700;">${esc(
          negotiation.resourceTitle
        )}</p>
        <p style="margin:0 0 8px;color:rgba(255,255,255,.65);font-size:13px;line-height:1.5;">${esc(
          negotiation.lenderName
        )}’s agent proposed a deal.${terms ? ` ${terms}` : ''}</p>
        <a href="${link}" style="color:#ffd1ff;font-size:13px;font-weight:700;">Read the chat &amp; give your nod →</a>
      </div>`;
    })
    .join('');

  const unmatchedBlock = unmatched.length
    ? `<p style="margin:16px 0 6px;color:rgba(255,255,255,.75);font-size:13px;line-height:1.5;">Still needed (no shelf listing yet): <strong>${esc(
        unmatched.join(', ')
      )}</strong>. Add a listing or invite someone who has one.</p>`
    : '';

  const html = `
  <!DOCTYPE html>
  <html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Your host agent needs a nod</title></head>
  <body style="margin:0;padding:0;background:#0f0f0f;font-family:'Comfortaa','Nunito','Quicksand',Arial,sans-serif;">
    <div style="max-width:600px;margin:0 auto;padding:20px;">
      <div style="background:linear-gradient(-45deg,#b9a7ff,#9bd8ff);padding:24px;border-radius:14px 14px 0 0;">
        <p style="margin:0 0 4px;color:#16152a;opacity:.7;font-size:12px;letter-spacing:.08em;text-transform:uppercase;">Loob · Host an event</p>
        <h1 style="margin:0;color:#16152a;font-size:24px;font-weight:900;">Your host agent needs a nod</h1>
      </div>
      <div style="background:#1a1a1a;padding:24px;border-radius:0 0 14px 14px;color:#fff;">
        <p style="margin:0 0 14px;line-height:1.6;color:rgba(255,255,255,.85);">Your Loob agent went out for <strong>${eventName}</strong> and came back with ${
          count > 0
            ? `${count} proposed deal${count === 1 ? '' : 's'} that need${count === 1 ? 's' : ''} your green light.`
            : 'nothing to confirm yet — the shelf has no match for your needs.'
        }</p>
        ${proposalRows}
        ${unmatchedBlock}
        <p style="margin:18px 0 0;line-height:1.6;font-size:13px;color:rgba(255,255,255,.6);">This is one batched email for the whole event. Deals only take effect when both sides confirm.</p>
        <p style="margin:20px 0 0;line-height:1.6;color:rgba(255,255,255,.75);">— Your Loob agent</p>
      </div>
      <p style="text-align:center;color:rgba(255,255,255,.35);font-size:12px;margin:14px 0 0;">You are getting this because your Loob agent coordinated an event on your behalf.</p>
    </div>
  </body></html>`;

  result.attempted = 1;
  try {
    await sendEmail({ to, subject, html });
    result.sent = 1;
  } catch (err: any) {
    console.warn('[loobrary] host event digest not sent:', err?.message || err);
  }
  return result;
}
