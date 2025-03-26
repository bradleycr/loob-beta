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
      'date-fns'
    ],
    // Packages that should be completely excluded from the server build
    serverComponentsExternalPackages: ['canvas', 'sharp']
  },
  
  // External packages for serverless environment - server packages that should be bundled by webpack
  serverExternalPackages: [],
  
  // Configure image behavior
  images: {
    domains: [
      // Your existing image domains here...
    ]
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
  
  // Improved webpack configuration for better caching and chunks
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
          },
          // Add a specific cache group for react-leaflet to ensure it's in a single chunk
          reactLeaflet: {
            name: 'react-leaflet',
            test: /[\\/]node_modules[\\/](react-leaflet|@react-leaflet)[\\/]/,
            priority: 20, // Higher priority than vendor
            chunks: 'all',
            reuseExistingChunk: true,
          },
          common: {
            name: 'common',
            minChunks: 2,
            priority: 5,
            chunks: 'all',
            reuseExistingChunk: true,
          },
        },
      };
    }
    
    return config;
  },
  
  // Security: Remove X-Powered-By header
  poweredByHeader: false
}

module.exports = nextConfig;
  