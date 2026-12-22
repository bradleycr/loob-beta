/**
 * Feature flags for functionality that is not ready for general availability.
 * Hidden by default; set the env var to "true" to expose it again.
 */
export const FEATURES = {
  /** Omi device integration (linking, sending memories/conversations). */
  omiIntegration: process.env.NEXT_PUBLIC_ENABLE_OMI === 'true',
} as const;
