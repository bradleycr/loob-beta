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
    // Disable optimizeCss to fix styling issues
    optimizeCss: false,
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
    ],
    // Disable runtime JS for improved performance
    // This can help with initial load time
    disableOptimizedLoading: false
  },
  // External packages for serverless environment
  serverExternalPackages: ['sharp', 'canvas'],
  
  // Configure PWA behavior
  images: {
    domains: [
      // Your existing image domains here...
    ],
    // Enable image optimization for PWA
    minimumCacheTTL: 60,
  },
  
  // PWA-friendly headers
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            // Allow installation as PWA from any origin
            key: 'Cross-Origin-Embedder-Policy',
            value: 'require-corp',
          },
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
          },
          {
            key: 'Cross-Origin-Resource-Policy',
            value: 'cross-origin',
          },
        ],
      },
      {
        // Service worker should be served from the root
        source: '/sw.js',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, must-revalidate',
          },
          {
            key: 'Service-Worker-Allowed',
            value: '/',
          },
        ],
      },
      {
        // Manifest file should be properly cached
        source: '/manifest.json',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/manifest+json',
          },
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400',
          },
        ],
      },
      {
        // Cache PWA assets properly
        source: '/icons/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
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
      // Disable some development features for faster builds
      config.watchOptions = {
        ignored: ['**/node_modules', '**/.git'],
        aggregateTimeout: 300,
        poll: 1000,
      };
      
      // Determine the appropriate cache name based on the runtime
      let cacheName = 'next-client-cache';
      if (isServer) {
        cacheName = nextRuntime === 'edge' ? 'next-edge-cache' : 'next-server-cache';
      }

      // Use filesystem cache to speed up builds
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

    // Handle fallbacks for client-side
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
  // Handle non-existent pages gracefully
  onDemandEntries: {
    maxInactiveAge: 25 * 1000,
    pagesBufferLength: 2,
  },
  // Add compression for text-based assets
  compress: true,
}

module.exports = withBundleAnalyzer(nextConfig);
  