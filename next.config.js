// next.config.js
/** @type {import('next').NextConfig} */
const withBundleAnalyzer = process.env.ANALYZE === 'true' 
  ? require('@next/bundle-analyzer')({ enabled: true })
  : (config) => config;

const nextConfig = {
  eslint: {
    // Don't run ESLint during production builds
    ignoreDuringBuilds: true,
  },
  typescript: {
    // Don't run type checking during production builds
    ignoreBuildErrors: true,
  },
  // Configure experimental features
  experimental: {
    serverActions: {
      bodySizeLimit: '2mb',
      allowedOrigins: ['localhost:3000']
    },
    // Enable optimizeCss for production builds
    optimizeCss: true,
    // Improve code splitting for faster loading
    optimizePackageImports: [
      '@mui/material',
      '@mui/icons-material',
      'framer-motion',
      'react-icons',
      '@babylonjs/core',
      'three',
      'p5',
      'leaflet'
    ]
  },
  // External packages for serverless environment (moved from experimental.serverComponentsExternalPackages)
  serverExternalPackages: ['sharp', 'canvas'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:",
              "worker-src 'self' blob:",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://fonts.cdnfonts.com",
              "font-src 'self' https://fonts.gstatic.com https://fonts.cdnfonts.com",
              "img-src 'self' data: blob: https:",
              "connect-src 'self' https://* wss://* api.openai.com",
              "media-src 'self' blob: mediastream: data:",
              "frame-src 'self' blob: data:"
            ].join('; ')
          }
        ],
      },
    ]
  },
  reactStrictMode: true,
  webpack: (config, { dev, isServer, nextRuntime }) => {
    // Optimize webpack configuration
    if (dev) {
      // Determine the appropriate cache name based on the runtime
      let cacheName = 'next-client-cache';
      if (isServer) {
        cacheName = nextRuntime === 'edge' ? 'next-edge-cache' : 'next-server-cache';
      }

      config.cache = {
        type: 'filesystem',
        buildDependencies: {
          config: [__filename],
        },
        name: cacheName,
        version: `${cacheName}-${process.env.NODE_ENV}`,
        maxAge: 7 * 24 * 60 * 60 * 1000, // 1 week
      };
    }

    // For production builds, optimize further
    if (!dev) {
      // Use SplitChunksPlugin for better code splitting
      config.optimization.splitChunks = {
        chunks: 'all',
        maxInitialRequests: 25,
        minSize: 20000,
        cacheGroups: {
          default: false, // Disable the default cache group
          vendors: false, // Disable the vendors cache group
          framework: {
            name: 'framework',
            chunks: 'all',
            test: /[\\/]node_modules[\\/](react|react-dom|scheduler|prop-types)[\\/]/,
            priority: 40,
            enforce: true
          },
          commons: {
            name: 'commons',
            chunks: 'all',
            minChunks: 2,
            priority: 20,
            reuseExistingChunk: true
          },
          lib: {
            test: /[\\/]node_modules[\\/]/,
            chunks: 'all',
            priority: 10,
            reuseExistingChunk: true,
            name(module) {
              // Safely extract package name
              const packageNameMatch = module.context ? 
                module.context.match(/[\\/]node_modules[\\/](.*?)([\\/]|$)/) : null;
              return packageNameMatch ? 
                `npm.${packageNameMatch[1].replace('@', '')}` : 
                'npm.vendor';
            }
          }
        }
      };
    }

    // Ignore canvas module on the server
    if (isServer && nextRuntime !== 'edge') {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        canvas: false,
      };
    }

    // Handle dat.gui
    config.externals = [...(config.externals || [])];
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        crypto: false,
        path: false,
      };
    }

    // Handle dat.gui specifically
    config.module.rules.push({
      test: /dat.gui/,
      use: 'null-loader',
    });

    return config;
  },
  // Optimize output for production
  output: 'standalone',
  // Security: Remove X-Powered-By header
  poweredByHeader: false,
  images: {
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
      },
      {
        protocol: 'https',
        hostname: 'loob-beta.vercel.app',
      },
      {
        protocol: 'https',
        hostname: '*.supabase.co',
      }
    ],
  },
  // Handle non-existent pages gracefully
  onDemandEntries: {
    maxInactiveAge: 25 * 1000,
    pagesBufferLength: 2,
  },
  // Add compression for text-based assets
  compress: true,
}

module.exports = withBundleAnalyzer(nextConfig);
  