// Edge-compatible password verification specifically for Telegram webhook
// This is a separate implementation from the main app's password handling
export async function verifyTelegramPassword(password: string, hash: string): Promise<boolean> {
  try {
    // Parse the hash to get salt and iterations
    const [_, salt, hashValue] = hash.split('$');
    
    // Convert password to ArrayBuffer
    const encoder = new TextEncoder();
    const passwordBuffer = encoder.encode(password + salt);
    
    // Use Web Crypto API to create hash
    const hashBuffer = await crypto.subtle.digest('SHA-256', passwordBuffer);
    
    // Convert to base64 for comparison
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    
    // Compare with stored hash
    return hashHex === hashValue;
  } catch (error) {
    console.error('Password verification error:', error);
    return false;
  }
}

// Helper function to create hash for new passwords (if needed for Telegram operations)
export async function hashTelegramPassword(password: string): Promise<string> {
  // Generate random salt
  const salt = crypto.randomUUID();
  
  // Convert password to ArrayBuffer
  const encoder = new TextEncoder();
  const passwordBuffer = encoder.encode(password + salt);
  
  // Use Web Crypto API to create hash
  const hashBuffer = await crypto.subtle.digest('SHA-256', passwordBuffer);
  
  // Convert to base64
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  
  // Return formatted hash string
  return `sha256$${salt}$${hashHex}`;
} 