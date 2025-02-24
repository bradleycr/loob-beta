// Convert string to ArrayBuffer
async function stringToArrayBuffer(str: string): Promise<ArrayBuffer> {
  const encoder = new TextEncoder();
  return encoder.encode(str);
}

// Convert ArrayBuffer to hex string
function arrayBufferToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyTelegramData(data: any): Promise<boolean> {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    throw new Error('TELEGRAM_BOT_TOKEN is not set');
  }

  const { hash, ...userData } = data;
  
  if (!hash) {
    return false;
  }

  // Create data check string
  const dataCheckArr = Object.keys(userData)
    .sort()
    .map(key => `${key}=${userData[key]}`);
  
  const dataCheckString = dataCheckArr.join('\n');
  
  // Create secret key from bot token using Web Crypto API
  const tokenBuffer = await stringToArrayBuffer(process.env.TELEGRAM_BOT_TOKEN);
  const secretKey = await crypto.subtle.digest('SHA-256', tokenBuffer);
  
  // Calculate HMAC using Web Crypto API
  const hmacKey = await crypto.subtle.importKey(
    'raw',
    secretKey,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  
  const dataBuffer = await stringToArrayBuffer(dataCheckString);
  const signature = await crypto.subtle.sign(
    'HMAC',
    hmacKey,
    dataBuffer
  );
  
  const calculatedHash = arrayBufferToHex(signature);
  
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