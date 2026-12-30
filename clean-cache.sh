#!/bin/bash

# Enhanced Next.js development cache cleanup script

echo "🧹 Deep cleaning Next.js caches and build artifacts..."

# Remove Next.js build folder completely
if [ -d ".next" ]; then
  echo "Removing .next build folder..."
  rm -rf .next
fi

# Remove node_modules/.cache
if [ -d "node_modules/.cache" ]; then
  echo "Removing webpack cache..."
  rm -rf node_modules/.cache
fi

# Remove any SWC cache files
if [ -d ".swc" ]; then
  echo "Removing SWC cache..."
  rm -rf .swc
fi

# Remove TypeScript build info
if [ -f "tsconfig.tsbuildinfo" ]; then
  echo "Removing TypeScript build info..."
  rm -f tsconfig.tsbuildinfo
fi

# Remove any lingering Next.js cache files

# Optionally clear the global Next.js cache (uncommment if needed)
# rm -rf ~/.cache/next

echo "✨ Deep cache cleanup complete!"
echo "You can now run 'npm run dev' for a completely fresh build" 