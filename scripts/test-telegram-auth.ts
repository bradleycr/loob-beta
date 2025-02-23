import { Telegram } from 'telegraf';
import dotenv from 'dotenv';

dotenv.config();

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN!;
const telegram = new Telegram(TELEGRAM_BOT_TOKEN);

// Your Vercel deployment URL
const VERCEL_URL = 'loob-beta-g4kdo7py4-new-seks-team.vercel.app';

async function testTelegramAuth() {
  try {
    if (!TELEGRAM_BOT_TOKEN) {
      throw new Error('TELEGRAM_BOT_TOKEN not set in environment variables');
    }

    // Set webhook URL
    const webhookUrl = `https://${VERCEL_URL}/api/telegram/webhook`;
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