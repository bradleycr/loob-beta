/**
 * Shared configuration for the Omi integration.
 *
 * OMI_APP_ID in some environments still holds the placeholder "loob_app";
 * Omi's API rejects that, so fall back to the registered integration id.
 * The API key must come from the environment — never hard-code or log it.
 */
export const OMI_DEFAULT_APP_ID = '01JQCQ7JKCCQN27WXR2SHVCQQR';
export const OMI_API_HOST = 'https://api.omi.me/v2';

export function getOmiAppId(): string {
  const raw = (process.env.OMI_APP_ID || '').trim();
  if (!raw || raw === 'loob_app' || raw === 'loob') return OMI_DEFAULT_APP_ID;
  return raw;
}

export function getOmiApiKey(): string | null {
  const key = (process.env.OMI_API_KEY || '').trim();
  return key.length > 0 ? key : null;
}

export function omiUserUrl(resource: 'memories' | 'conversations', omiUid: string): string {
  return `${OMI_API_HOST}/integrations/${getOmiAppId()}/user/${resource}?uid=${encodeURIComponent(omiUid)}`;
}

export function omiAuthHeaders(apiKey: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
}

/** Extract a short, safe upstream error description for the UI/response. */
export async function readOmiErrorDetails(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return await response.text().catch(() => '');
  }
}
