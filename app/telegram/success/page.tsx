import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'LOOB - Connected Successfully',
  description: 'Your LOOB account is now connected with Telegram'
};

export default function TelegramSuccessPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-green-500 to-teal-600 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl p-8 max-w-md w-full text-center">
        <div className="text-6xl mb-4">✨</div>
        <h1 className="text-3xl font-bold text-gray-900 mb-4">
          Successfully Connected!
        </h1>
        <p className="text-gray-600 mb-8">
          Your LOOB account is now linked with Telegram. You can close this window and return to the bot.
        </p>
        <div className="text-sm text-gray-500">
          <p>Return to Telegram and start using the bot!</p>
        </div>
      </div>
    </div>
  );
} 