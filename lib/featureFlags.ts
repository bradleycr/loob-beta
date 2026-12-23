/**
 * Feature flags for functionality that is not ready for general availability.
 * Hidden by default; set the env var to "true" to expose it again.
 */
export const FEATURES = {
  /** Omi device integration (linking, sending memories/conversations). */
  omiIntegration: process.env.NEXT_PUBLIC_ENABLE_OMI === 'true',
  /**
   * Anonymous guest browsing. Off for production: every visitor signs in with
   * an email magic link, so only real accounts and their data are in play.
   * Flip NEXT_PUBLIC_ENABLE_GUEST=true to re-open the guest entry point.
   */
  guestAccess: process.env.NEXT_PUBLIC_ENABLE_GUEST === 'true',
} as const;
