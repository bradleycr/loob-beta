/**
 * Telegram integration type definitions
 */

/**
 * Represents a linking code for connecting a Telegram account to a Loob account
 */
export interface TelegramLinkCode {
  /**
   * The unique code to be sent to the Telegram bot
   */
  code: string;
  
  /**
   * ISO-8601 timestamp string representing when the code expires
   */
  expiresAt: string;
  
  /**
   * Optional user ID this code is associated with
   */
  userId?: string;
}

/**
 * Response from the Telegram link code API
 */
export interface TelegramLinkResponse {
  /**
   * Whether the operation was successful
   */
  success: boolean;
  
  /**
   * The generated linking code data
   */
  data?: TelegramLinkCode;
  
  /**
   * Error message if the operation failed
   */
  message?: string;
} 