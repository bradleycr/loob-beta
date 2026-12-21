import { Telegram } from 'telegraf';

const telegram = new Telegram(process.env.TELEGRAM_BOT_TOKEN!);

// Payload shape expected by the loobrary-signup API (mirrors AddEntry's form data)
interface TelegramFormDataPayload {
  title: string;
  offeringType: string;
  description: string;
  tags: string[];
  loobricateId: string;
  photoUrls: string[];
  location?: string;
  latitude?: number;
  longitude?: number;
}

// Define the structure for Telegram resource upload
interface TelegramResourceUpload {
  type: 'Location' | 'Talent' | 'Gear';
  title: string;
  description: string;
  photos: string[];
  tags: string[];
  loobricateId: string;
  location?: {
    address: string;
    latitude: number;
    longitude: number;
  };
}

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
    const input = typeof photo === 'string' ? photo : { source: photo };
    return await telegram.sendPhoto(chatId, input, options);
  } catch (error) {
    console.error('Error sending Telegram photo:', error);
    throw error;
  }
}

// New function to handle file uploads from Telegram
export async function handleFileUpload(chatId: number | string, fileId: string): Promise<string> {
  try {
    const file = await telegram.getFile(fileId);
    if (!file.file_path) {
      throw new Error('File path not found');
    }
    
    // Get the file URL from Telegram
    const fileUrl = `https://api.telegram.org/file/bot${process.env.TELEGRAM_BOT_TOKEN}/${file.file_path}`;
    return fileUrl;
  } catch (error) {
    console.error('Error handling file upload:', error);
    throw error;
  }
}

// New function to create a resource entry from Telegram data
export async function createResourceFromTelegram(
  telegramUserId: string,
  resourceData: TelegramResourceUpload
): Promise<void> {
  try {
    // Convert Telegram resource data to FormData format
    const formData: Partial<TelegramFormDataPayload> = {
      title: resourceData.title,
      offeringType: resourceData.type.toLowerCase(),
      description: resourceData.description,
      tags: resourceData.tags,
      loobricateId: resourceData.loobricateId,
      photoUrls: resourceData.photos,
      location: resourceData.location?.address,
      latitude: resourceData.location?.latitude,
      longitude: resourceData.location?.longitude,
    };

    // Send the data to your API endpoint
    const response = await fetch(`${process.env.NEXT_PUBLIC_APP_URL}/api/loobrary-signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Auth': 'true',
        'X-Telegram-User-Id': telegramUserId
      },
      body: JSON.stringify(formData)
    });

    if (!response.ok) {
      throw new Error('Failed to create resource');
    }
  } catch (error) {
    console.error('Error creating resource from Telegram:', error);
    throw error;
  }
} 