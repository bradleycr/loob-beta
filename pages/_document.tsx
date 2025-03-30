import { Html, Head, Main, NextScript } from 'next/document';

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <meta 
          name="viewport" 
          content="width=device-width, initial-scale=1.0, viewport-fit=cover, maximum-scale=5.0" 
        />
        <meta name="theme-color" content="#0F0F0F" />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
} 