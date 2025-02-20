import { Telegraf } from 'telegraf';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
dotenv.config({ path: path.join(process.cwd(), '.env.local') });

async function launchBot() {
  console.log('Launching Telegram Bot...\n');

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.error('❌ TELEGRAM_BOT_TOKEN is not set in .env.local');
    process.exit(1);
  }

  const bot = new Telegraf(token);

  try {
    // Get bot information
    const botInfo = await bot.telegram.getMe();
    console.log('Bot Info:', botInfo);

    // Check webhook status
    const webhookInfo = await bot.telegram.getWebhookInfo();
    console.log('\nWebhook Info:', webhookInfo);

    if (webhookInfo.url) {
      console.log('\nRemoving existing webhook...');
      await bot.telegram.deleteWebhook();
      console.log('✅ Webhook removed');
    }

    // Set up webhook
    const webhookUrl = `${process.env.NEXT_PUBLIC_APP_URL}/api/telegram`;
    console.log(`\nSetting webhook to: ${webhookUrl}`);
    
    await bot.telegram.setWebhook(webhookUrl);
    console.log('✅ Webhook set successfully');

    // Verify webhook was set
    const newWebhookInfo = await bot.telegram.getWebhookInfo();
    console.log('\nNew Webhook Info:', newWebhookInfo);

    if (newWebhookInfo.url !== webhookUrl) {
      throw new Error('Webhook URL mismatch');
    }

    console.log('\n✅ Bot is ready to receive updates!');
    console.log(`Bot username: @${botInfo.username}`);
    console.log('Try sending /start to your bot');

  } catch (error) {
    console.error('\n❌ Error launching bot:', error);
    process.exit(1);
  }
}

launchBot(); 