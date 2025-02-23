import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'LOOB - Telegram Login',
  description: 'Connect your LOOB account with Telegram'
};

export default function TelegramLoginPage() {
  const botUsername = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME!;
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl p-8 max-w-md w-full">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Connect with LOOB</h1>
          <p className="text-gray-600">
            Link your LOOB account with Telegram to access resources on the go
          </p>
        </div>

        {/* Telegram Widget Container */}
        <div className="flex justify-center mb-6" id="telegram-login">
          <script
            async
            src="https://telegram.org/js/telegram-widget.js?22"
            data-telegram-login={botUsername}
            data-size="large"
            data-radius="8"
            data-request-access="write"
            data-userpic="true"
            data-auth-url={`${process.env.NEXT_PUBLIC_APP_URL}/api/telegram/auth`}
          />
        </div>

        <div className="text-sm text-gray-500 text-center">
          <p>Make sure your Telegram username matches your LOOB pseudonym</p>
        </div>
      </div>
    </div>
  );
} 