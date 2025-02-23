import { createHash, createHmac } from 'crypto';

export function verifyTelegramData(data: any): boolean {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    throw new Error('TELEGRAM_BOT_TOKEN is not set');
  }

  const { hash, ...userData } = data;
  
  if (!hash) {
    return false;
  }

  const dataCheckArr = Object.keys(userData)
    .sort()
    .map(key => `${key}=${userData[key]}`);
  
  const dataCheckString = dataCheckArr.join('\n');
  
  const secretKey = createHash('sha256')
    .update(process.env.TELEGRAM_BOT_TOKEN)
    .digest();
  
  const calculatedHash = createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');
  
  return calculatedHash === hash;
}

export function generateTelegramLoginLink(botUsername: string): string {
  return `https://telegram.me/${botUsername}?start=auth`;
}

export function generateTelegramDeepLink(botUsername: string, payload: string): string {
  return `https://telegram.me/${botUsername}?start=${encodeURIComponent(payload)}`;
}

export function extractTelegramUserData(from: any) {
  return {
    id: from.id.toString(),
    username: from.username,
    firstName: from.first_name,
    lastName: from.last_name,
    languageCode: from.language_code
  };
} 