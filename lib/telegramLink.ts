// Telegram account linking: short-lived codes that tie a Loob account to a
// Telegram chat. Codes live in the `telegramLinkCodes` collection so the web
// app (which issues them) and the Telegram bot (which redeems them) agree on
// the same store — an in-memory Map does not survive across serverless
// invocations.

import { randomInt } from 'crypto';
import { getCollection } from './astradb';

export const TELEGRAM_LINK_CODE_TTL_MS = 10 * 60 * 1000;
// Unambiguous alphabet (no 0/O, 1/I/L) — users read these off a screen and type them.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;

export function normalizeTelegramLinkCode(raw: string): string {
  return (raw || '').trim().toUpperCase();
}

function generateCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

export interface IssuedLinkCode {
  code: string;
  expiresAt: Date;
}

/**
 * Issue a fresh link code for a user. Any earlier unused codes for the same
 * user are revoked so only the most recent code on screen works.
 */
export async function createTelegramLinkCode(userId: string): Promise<IssuedLinkCode> {
  const collection = await getCollection('telegramLinkCodes');

  // Revoke previous unused codes for this user.
  const previous = await collection.find({ userId, used: false }).toArray();
  for (const doc of previous) {
    await collection.updateOne(
      { _id: doc._id },
      { $set: { used: true, revokedAt: new Date().toISOString() } }
    );
  }

  // Collisions are astronomically unlikely with 31^6 codes, but a used/expired
  // code must never be resurrected by re-issuing the same string.
  let code = generateCode();
  for (let attempt = 0; attempt < 5; attempt++) {
    const clash = await collection.findOne({ code });
    if (!clash) break;
    code = generateCode();
  }

  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + TELEGRAM_LINK_CODE_TTL_MS);

  await collection.insertOne({
    code,
    userId,
    used: false,
    createdAt: createdAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
  });

  return { code, expiresAt };
}

export type ConsumeLinkCodeResult =
  | { status: 'ok'; userId: string }
  | { status: 'invalid' }
  | { status: 'expired' };

/**
 * Redeem a link code: look it up, check expiry, and mark it used in one step.
 */
export async function consumeTelegramLinkCode(rawCode: string): Promise<ConsumeLinkCodeResult> {
  const code = normalizeTelegramLinkCode(rawCode);
  if (!code) return { status: 'invalid' };

  const collection = await getCollection('telegramLinkCodes');
  const doc = await collection.findOne({ code, used: false });
  if (!doc) return { status: 'invalid' };

  const expiresAtMs = new Date(doc.expiresAt).getTime();
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
    await collection.updateOne(
      { _id: doc._id },
      { $set: { used: true, usedAt: new Date().toISOString() } }
    );
    return { status: 'expired' };
  }

  const result = await collection.updateOne(
    { _id: doc._id, used: false },
    { $set: { used: true, usedAt: new Date().toISOString() } }
  );
  if (result.matchedCount === 0 || result.modifiedCount === 0) {
    // Someone else redeemed it concurrently.
    return { status: 'invalid' };
  }

  return { status: 'ok', userId: String(doc.userId) };
}

/**
 * Attach a Telegram chat id to a Loob account. User documents are keyed by
 * `_id`; older records may carry a `userId` field instead, so fall back to it.
 */
export async function linkTelegramAccount(userId: string, telegramId: number | string): Promise<boolean> {
  try {
    const collection = await getCollection('usersandloobricates');
    const update = {
      $set: {
        telegramId: String(telegramId),
        updatedAt: new Date().toISOString(),
      },
    };

    let result = await collection.updateOne({ _id: userId }, update);
    if (result.matchedCount === 0) {
      result = await collection.updateOne({ userId }, update);
    }
    return result.matchedCount > 0;
  } catch (error) {
    console.error('Error linking telegram account:', error);
    return false;
  }
}

/** Remove the Telegram link from a Loob account. */
export async function unlinkTelegramAccount(userId: string): Promise<boolean> {
  try {
    const collection = await getCollection('usersandloobricates');
    const result = await collection.updateOne(
      { _id: userId },
      { $unset: { telegramId: '' }, $set: { updatedAt: new Date().toISOString() } }
    );
    return result.matchedCount > 0;
  } catch (error) {
    console.error('Error unlinking telegram account:', error);
    return false;
  }
}
