import type { Metadata } from 'next';
import { Inter, Space_Grotesk, Comfortaa } from "next/font/google";
import './globals.css';
import { ClientLayout } from '../components/ClientLayout';
import { GlobalStateProvider } from '../components/GlobalStateContext';
import { AuthInitializer } from '../components/AuthInitializer';

// Font setup
const inter = Inter({ subsets: ['latin'] });
const spaceGrotesk = Space_Grotesk({ 
  subsets: ['latin'],
  variable: '--font-primary'
});
const comfortaa = Comfortaa({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-loob',
  display: 'swap',
  fallback: ['Quicksand', 'Outfit', 'Nunito', 'Varela Round', 'sans-serif'],
  preload: true,
  adjustFontFallback: true
});

// Server component for metadata (keep this without 'use client')
export const metadata: Metadata = {
  title: 'Loob',
  description: 'A platform for connecting and transforming experiences',
};

// PWA meta tags
const pwaMetaTags = (
  <>
    <meta name="application-name" content="Loob" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="Loob" />
    <meta name="description" content="Loob - Connecting communities through advanced digital solutions" />
    <meta name="format-detection" content="telephone=no" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="msapplication-TileColor" content="#FF4D4D" />
    <meta name="msapplication-tap-highlight" content="no" />
    <meta name="theme-color" content="#FF4D4D" />
          
    <link rel="apple-touch-icon" href="/icons/icon-144x144.png" />
    <link rel="apple-touch-icon" sizes="152x152" href="/icons/icon-152x152.png" />
    <link rel="apple-touch-icon" sizes="192x192" href="/icons/icon-192x192.png" />
    <link rel="apple-touch-icon" sizes="128x128" href="/icons/icon-128x128.png" />
    
    <link rel="icon" type="image/png" sizes="32x32" href="/icons/icon-32x32.png" />
    <link rel="icon" type="image/png" sizes="16x16" href="/icons/icon-16x16.png" />
    <link rel="manifest" href="/manifest.json" />
    <link rel="shortcut icon" href="/favicon.ico" />
          
    <meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, viewport-fit=cover, user-scalable=no" />
    
    {/* iOS splash screens */}
    <link rel="apple-touch-startup-image" href="/icons/icon-512x512.png" media="(device-width: 1024px) and (device-height: 1366px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" />
    <link rel="apple-touch-startup-image" href="/icons/icon-384x384.png" media="(device-width: 834px) and (device-height: 1194px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" />
    <link rel="apple-touch-startup-image" href="/icons/icon-384x384.png" media="(device-width: 768px) and (device-height: 1024px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" />
    <link rel="apple-touch-startup-image" href="/icons/icon-192x192.png" media="(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" />
    <link rel="apple-touch-startup-image" href="/icons/icon-192x192.png" media="(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" />
    <link rel="apple-touch-startup-image" href="/icons/icon-192x192.png" media="(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" />
    <link rel="apple-touch-startup-image" href="/icons/icon-192x192.png" media="(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" />
    <link rel="apple-touch-startup-image" href="/icons/icon-192x192.png" media="(device-width: 320px) and (device-height: 568px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" />
  </>
);

// Server component for layout
export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={`${spaceGrotesk.variable} ${comfortaa.variable} h-full overflow-x-hidden`}>
      <head>
        {pwaMetaTags}
      </head>
      <body className={`bg-background-primary text-text-primary min-h-screen h-screen flex flex-col overflow-hidden antialiased ${inter.className}`}>
        <GlobalStateProvider>
          <AuthInitializer>
            <ClientLayout>
              {children}
            </ClientLayout>
          </AuthInitializer>
        </GlobalStateProvider>
      </body>
    </html>
  );
}