// Simple in-memory rate limiter for Telegram webhook
// For production, consider using Redis or a similar distributed solution

interface RateLimitEntry {
  count: number;
  firstAttempt: number;
}

const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
const MAX_ATTEMPTS = 30; // 30 requests per minute

const rateLimitMap = new Map<number, RateLimitEntry>();

export function isRateLimited(chatId: number): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(chatId);

  if (!entry) {
    rateLimitMap.set(chatId, { count: 1, firstAttempt: now });
    return false;
  }

  // Reset if window has passed
  if (now - entry.firstAttempt > RATE_LIMIT_WINDOW) {
    rateLimitMap.set(chatId, { count: 1, firstAttempt: now });
    return false;
  }

  // Increment count
  entry.count++;
  rateLimitMap.set(chatId, entry);

  // Check if over limit
  return entry.count > MAX_ATTEMPTS;
}

// Cleanup old entries periodically
setInterval(() => {
  const now = Date.now();
  for (const [chatId, entry] of rateLimitMap.entries()) {
    if (now - entry.firstAttempt > RATE_LIMIT_WINDOW) {
      rateLimitMap.delete(chatId);
    }
  }
}, RATE_LIMIT_WINDOW); 