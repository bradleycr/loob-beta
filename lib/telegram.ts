import { Telegram } from 'telegraf';

const telegram = new Telegram(process.env.TELEGRAM_BOT_TOKEN!);

export async function sendMessage(chatId: number | string, text: string, options: any = {}) {
  try {
    return await telegram.sendMessage(chatId, text, options);
  } catch (error) {
    console.error('Error sending Telegram message:', error);
    throw error;
  }
}

export async function editMessage(chatId: number | string, messageId: number, text: string, options: any = {}) {
  try {
    return await telegram.editMessageText(chatId, messageId, undefined, text, options);
  } catch (error) {
    console.error('Error editing Telegram message:', error);
    throw error;
  }
}

export async function deleteMessage(chatId: number | string, messageId: number) {
  try {
    return await telegram.deleteMessage(chatId, messageId);
  } catch (error) {
    console.error('Error deleting Telegram message:', error);
    throw error;
  }
}

export async function sendPhoto(chatId: number | string, photo: string | Buffer, options: any = {}) {
  try {
    return await telegram.sendPhoto(chatId, photo, options);
  } catch (error) {
    console.error('Error sending Telegram photo:', error);
    throw error;
  }
} 