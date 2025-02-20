// Required environment variables and their types
interface EnvVars {
  // Supabase Configuration
  NEXT_PUBLIC_SUPABASE_URL: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;

  // AstraDB Configuration
  ASTRA_DB_APPLICATION_TOKEN: string;
  ASTRA_DB_ENDPOINT: string;

  // OpenAI Configuration
  OPENAI_API_KEY: string;

  // Together.AI Configuration
  TOGETHER_API_KEY: string;

  // Telegram Bot Configuration
  TELEGRAM_BOT_TOKEN: string;

  // App URL
  NEXT_PUBLIC_APP_URL: string;
}

// Get environment variables with type checking
function getEnvVars(): EnvVars {
  // Check if we're in a browser environment
  const isBrowser = typeof window !== 'undefined';

  // In browser, we only need public env vars
  if (isBrowser) {
    return {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL!,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      SUPABASE_SERVICE_ROLE_KEY: '', // Not needed in browser
      ASTRA_DB_APPLICATION_TOKEN: '',
      ASTRA_DB_ENDPOINT: '',
      OPENAI_API_KEY: '',
      TOGETHER_API_KEY: '',
      TELEGRAM_BOT_TOKEN: '',
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL!,
    } as EnvVars;
  }

  // Server-side environment variables
  const vars = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    ASTRA_DB_APPLICATION_TOKEN: process.env.ASTRA_DB_APPLICATION_TOKEN,
    ASTRA_DB_ENDPOINT: process.env.ASTRA_DB_ENDPOINT,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    TOGETHER_API_KEY: process.env.TOGETHER_API_KEY,
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  };

  // Validate server-side environment variables
  const missingVars = Object.entries(vars)
    .filter(([key, value]) => !value)
    .map(([key]) => key);

  if (missingVars.length > 0) {
    console.error('Missing required environment variables:', missingVars);
    
    // In development, throw error. In production, log warning
    if (process.env.NODE_ENV === 'development') {
      throw new Error(
        `Missing required environment variables: ${missingVars.join(', ')}\n` +
        'Please check your .env.local file and ensure all required variables are set.'
      );
    }
  }

  return vars as EnvVars;
}

// Get and validate environment variables
const envVars = getEnvVars();

// Export validated config
export const config = {
  supabase: {
    url: envVars.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: envVars.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    serviceRoleKey: envVars.SUPABASE_SERVICE_ROLE_KEY,
  },
  astraDb: {
    token: envVars.ASTRA_DB_APPLICATION_TOKEN,
    endpoint: envVars.ASTRA_DB_ENDPOINT,
  },
  openai: {
    apiKey: envVars.OPENAI_API_KEY,
  },
  together: {
    apiKey: envVars.TOGETHER_API_KEY,
  },
  telegram: {
    botToken: envVars.TELEGRAM_BOT_TOKEN,
  },
  app: {
    url: envVars.NEXT_PUBLIC_APP_URL,
  },
} as const;

// Export validation function for use in other files
export function validateConfig() {
  return config;
} 