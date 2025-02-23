import { Telegram } from 'telegraf';
import dotenv from 'dotenv';
import { execSync } from 'child_process';

dotenv.config();

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN!;
const telegram = new Telegram(TELEGRAM_BOT_TOKEN);

async function getPublicUrl(): Promise<string> {
  // Check if we're in Vercel
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }

  // For local development, use ngrok
  try {
    // Get ngrok public URL
    const ngrokUrl = execSync('curl -s http://localhost:4040/api/tunnels | jq -r .tunnels[0].public_url').toString().trim();
    if (ngrokUrl) {
      return ngrokUrl;
    }
  } catch (error) {
    console.log('Could not get ngrok URL. Make sure ngrok is running: npx ngrok http 3000');
  }

  throw new Error('No public URL available. Please set VERCEL_URL or run ngrok.');
}

async function testTelegramAuth() {
  try {
    if (!TELEGRAM_BOT_TOKEN) {
      throw new Error('TELEGRAM_BOT_TOKEN not set in environment variables');
    }

    // Get public URL
    const baseUrl = await getPublicUrl();
    const webhookUrl = `${baseUrl}/api/telegram/webhook`;
    console.log('Setting webhook to:', webhookUrl);
    
    // Remove any existing webhook
    await telegram.deleteWebhook();
    console.log('Deleted existing webhook');

    // Set new webhook
    const webhookResponse = await telegram.setWebhook(webhookUrl);
    console.log('Webhook set response:', webhookResponse);

    // Get webhook info
    const webhookInfo = await telegram.getWebhookInfo();
    console.log('Webhook info:', webhookInfo);

    // Send test message if TEST_CHAT_ID is set
    const testChatId = process.env.TEST_CHAT_ID;
    if (testChatId) {
      await telegram.sendMessage(
        testChatId,
        'Test authentication flow. Use /start to begin.'
      );
      console.log('Test message sent successfully to chat:', testChatId);
    } else {
      console.log('TEST_CHAT_ID not set. Skipping test message.');
    }

  } catch (error) {
    console.error('Test failed:', error);
    process.exit(1);
  }
}

// Run the test
testTelegramAuth().catch(console.error); 