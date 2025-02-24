import { NextResponse } from 'next/server';
import { Telegram } from 'telegraf';

export async function POST(req: Request) {
  try {
    if (!process.env.TELEGRAM_BOT_TOKEN) {
      throw new Error('TELEGRAM_BOT_TOKEN is not set');
    }
    if (!process.env.NEXT_PUBLIC_APP_URL) {
      throw new Error('NEXT_PUBLIC_APP_URL is not set');
    }

    const telegram = new Telegram(process.env.TELEGRAM_BOT_TOKEN);
    const webhookUrl = `${process.env.NEXT_PUBLIC_APP_URL}/api/telegram`;

    // Set up the webhook
    await telegram.setWebhook(webhookUrl);

    // Get webhook info
    const webhookInfo = await telegram.getWebhookInfo();

    return NextResponse.json({
      success: true,
      message: 'Webhook set successfully',
      webhookInfo
    });

  } catch (error) {
    console.error('Error setting webhook:', error);
    return NextResponse.json(
      { error: 'Failed to set webhook' },
      { status: 500 }
    );
  }
}

export async function GET(req: Request) {
  try {
    if (!process.env.TELEGRAM_BOT_TOKEN) {
      throw new Error('TELEGRAM_BOT_TOKEN is not set');
    }

    const telegram = new Telegram(process.env.TELEGRAM_BOT_TOKEN);
    const webhookInfo = await telegram.getWebhookInfo();

    return NextResponse.json({
      success: true,
      webhookInfo
    });

  } catch (error) {
    console.error('Error getting webhook info:', error);
    return NextResponse.json(
      { error: 'Failed to get webhook info' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    if (!process.env.TELEGRAM_BOT_TOKEN) {
      throw new Error('TELEGRAM_BOT_TOKEN is not set');
    }

    const telegram = new Telegram(process.env.TELEGRAM_BOT_TOKEN);
    await telegram.deleteWebhook();

    return NextResponse.json({
      success: true,
      message: 'Webhook deleted successfully'
    });

  } catch (error) {
    console.error('Error deleting webhook:', error);
    return NextResponse.json(
      { error: 'Failed to delete webhook' },
      { status: 500 }
    );
  }
} 