import { Telegraf } from 'telegraf';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
dotenv.config({ path: path.join(process.cwd(), '.env.local') });

async function testBot() {
  console.log('Starting test bot...\n');

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.error('❌ TELEGRAM_BOT_TOKEN is not set in .env.local');
    process.exit(1);
  }

  const bot = new Telegraf(token);

  // Simple /start command
  bot.command('start', async (ctx) => {
    console.log('Received /start command from:', ctx.from);
    try {
      await ctx.reply(
        "Hello! This is a test message. If you see this, the bot is working correctly! 👋",
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: 'Test Button', callback_data: 'test' }]
            ]
          }
        }
      );
      console.log('Successfully sent reply to /start command');
    } catch (error) {
      console.error('Error in /start command:', error);
      throw error;
    }
  });

  // Test button handler
  bot.action('test', async (ctx) => {
    console.log('Test button clicked by:', ctx.from);
    try {
      await ctx.reply('Button click received! 🎉');
      console.log('Successfully sent reply to button click');
    } catch (error) {
      console.error('Error in button handler:', error);
      throw error;
    }
  });

  try {
    // Get bot information
    const botInfo = await bot.telegram.getMe();
    console.log('Bot Info:', botInfo);

    // Remove any existing webhook
    console.log('\nRemoving existing webhook...');
    await bot.telegram.deleteWebhook();
    console.log('✅ Old webhook removed');

    // Set the new webhook
    const webhookUrl = `${process.env.NEXT_PUBLIC_APP_URL}/api/telegram`;
    console.log(`\nSetting webhook to: ${webhookUrl}`);
    
    await bot.telegram.setWebhook(webhookUrl);
    console.log('✅ Webhook set successfully');

    // Verify webhook was set
    const webhookInfo = await bot.telegram.getWebhookInfo();
    console.log('\nWebhook Info:', webhookInfo);

    if (webhookInfo.url !== webhookUrl) {
      throw new Error('Webhook URL mismatch');
    }

    console.log('\n✅ Test bot is ready!');
    console.log(`Bot username: @${botInfo.username}`);
    console.log('Try sending /start to test the bot');

  } catch (error) {
    console.error('\n❌ Error setting up test bot:', error);
    process.exit(1);
  }
}

testBot(); 