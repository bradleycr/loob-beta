import { Telegraf } from 'telegraf';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
dotenv.config({ path: path.join(process.cwd(), '.env.local') });

async function setupWebhook() {
  console.log('Setting up Telegram Webhook for production...\n');

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;

  if (!token || !appUrl) {
    console.error('❌ Missing required environment variables');
    process.exit(1);
  }

  const bot = new Telegraf(token);

  try {
    // Get bot information
    const botInfo = await bot.telegram.getMe();
    console.log('Bot Info:', botInfo);

    // Remove any existing webhook
    console.log('\nRemoving existing webhook...');
    await bot.telegram.deleteWebhook();
    console.log('✅ Old webhook removed');

    // Set the new webhook
    const webhookUrl = `${appUrl}/api/telegram`;
    console.log(`\nSetting webhook to: ${webhookUrl}`);
    
    await bot.telegram.setWebhook(webhookUrl, {
      drop_pending_updates: true, // Clear any pending updates
      allowed_updates: ['message', 'callback_query'] // Only allow specific updates
    });

    // Verify webhook was set
    const webhookInfo = await bot.telegram.getWebhookInfo();
    console.log('\nWebhook Info:', webhookInfo);

    if (webhookInfo.url !== webhookUrl) {
      throw new Error('Webhook URL mismatch');
    }

    console.log('\n✅ Production webhook setup complete!');
    console.log(`Bot username: @${botInfo.username}`);
    console.log(`Webhook URL: ${webhookUrl}`);
    console.log('\nYour bot is ready to receive messages!');

  } catch (error) {
    console.error('\n❌ Error setting up webhook:', error);
    process.exit(1);
  }
}

setupWebhook(); 