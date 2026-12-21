// next.config.js
/** @type {import('next').NextConfig} */
const webpack = require('webpack');

const nextConfig = {
  eslint: {
    // Don't run ESLint during production builds
    ignoreDuringBuilds: true,
  },
  typescript: {
    // Don't run type checking during production builds
    ignoreBuildErrors: true,
  },
  // Packages that should be completely excluded from the server build
  serverExternalPackages: ['sharp'],
  // Performance optimizations for development
  webpack: (config, { isServer, dev }) => {
    // Handle browser-only modules
    if (isServer) {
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
        crypto: require.resolve('crypto-browserify'),
        path: false,
        stream: require.resolve('stream-browserify'),
        buffer: require.resolve('buffer/'),
        process: require.resolve('process/browser'),
      };
      
      // Add polyfills for browser environment
      config.plugins.push(
        new webpack.ProvidePlugin({
          process: 'process/browser',
          Buffer: ['buffer', 'Buffer'],
        })
      );
    }
    
    // Development performance optimizations
    if (dev) {
      // Reduce the number of modules that are processed during HMR
      config.watchOptions = {
        ignored: ['**/node_modules', '**/.git', '**/.next', '**/dist'],
        aggregateTimeout: 300,
        poll: 1000,
      };
      
      // Add cache settings
      config.cache = {
        type: 'filesystem',
        // Limit cache size
        maxAge: 604800000, // 1 week
        buildDependencies: {
          config: [__filename],
        },
        compression: 'gzip',
      };
      
      // Reduce the number of builds in development
      config.snapshot = {
        ...config.snapshot,
        managedPaths: [/^(.+?[\\/]node_modules[\\/])/, /^(.+?[\\/]app[\\/])/, /^(.+?[\\/]components[\\/])/],
      };

      // Optimize development performance
      config.optimization = {
        ...config.optimization,
        removeAvailableModules: false,
        removeEmptyChunks: false,
        splitChunks: false,
      };
    }
    
    // Optimize vendor chunk splitting
    if (!dev) {
      // Consolidate chunk size for better caching
      config.optimization.splitChunks = {
        chunks: 'all',
        cacheGroups: {
          vendor: {
            name: 'vendor',
            test: /[\\/]node_modules[\\/]/,
            priority: 10,
            chunks: 'all',
            reuseExistingChunk: true,
            minSize: 20000,
            maxSize: 244000,
          },
          // Add a specific cache group for react-leaflet to ensure it's in a single chunk
          reactLeaflet: {
            name: 'react-leaflet',
            test: /[\\/]node_modules[\\/](react-leaflet|@react-leaflet)[\\/]/,
            priority: 20, // Higher priority than vendor
            chunks: 'all',
            reuseExistingChunk: true,
            minSize: 20000,
            maxSize: 244000,
          },
          mui: {
            name: 'mui',
            test: /[\\/]node_modules[\\/]@mui[\\/]/,
            priority: 15,
            chunks: 'all',
            reuseExistingChunk: true,
            minSize: 20000,
            maxSize: 244000,
          },
          common: {
            name: 'common',
            minChunks: 2,
            priority: 5,
            chunks: 'all',
            reuseExistingChunk: true,
            minSize: 20000,
            maxSize: 244000,
          },
        },
      };

      // Enable tree shaking
      config.optimization.usedExports = true;
      config.optimization.minimize = true;

      // Optimize module resolution
      config.resolve.modules = ['node_modules'];
      config.resolve.extensions = ['.ts', '.tsx', '.js', '.jsx', '.json'];

      // Add dynamic imports optimization
      config.optimization.moduleIds = 'deterministic';
      config.optimization.chunkIds = 'deterministic';
    }
    
    return config;
  },
  
  // Basic configuration without complex optimizations
  experimental: {
    // Enable server actions for form handling
    serverActions: {
      bodySizeLimit: '2mb',
      allowedOrigins: ['localhost:3000', 'localhost:3001']
    },
    // Improve build output by properly chunking modules
    optimizePackageImports: [
      '@mui/material',
      '@mui/icons-material',
      'framer-motion',
      'react-icons',
      'date-fns',
      'react',
      'react-dom',
      'next',
      '@datastax/astra-db-ts',
      'openai',
      'axios',
      'socket.io-client'
    ],
    // Enabling turbopack can significantly improve dev performance
    turbo: {
      loaders: {
        '.tsx': ['tsx']
      },
      rules: {
        // Properly formatted rules 
      }
    }
  },
  
  // Configure image behavior
  images: {
    domains: [
      // Your existing image domains here...
    ],
    unoptimized: true // Disable image optimization for better performance
  },
  
  // Basic headers for security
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
          }
        ],
      }
    ]
  },
  
  reactStrictMode: true,
  
  // Security: Remove X-Powered-By header
  poweredByHeader: false,

  // Hide the floating Next.js dev badge (it sits on top of the footer/nav)
  devIndicators: false,


  // Enable production source maps for better debugging
  productionBrowserSourceMaps: true,

  // Enable compression
  compress: true,

  // Optimize build output
  output: 'standalone'
}

module.exports = nextConfig;
  