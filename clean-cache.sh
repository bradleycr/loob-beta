#!/bin/bash

# Clean Next.js development cache script

echo "🧹 Cleaning Next.js caches and build artifacts..."

# Remove Next.js build folder
if [ -d ".next" ]; then
  echo "Removing .next build folder..."
  rm -rf .next
fi

# Remove webpack cache
if [ -d "node_modules/.cache" ]; then
  echo "Removing webpack cache..."
  rm -rf node_modules/.cache
fi

# Clear package manager caches (optional)
echo "Cleaning package manager caches..."
if command -v yarn &> /dev/null; then
  yarn cache clean
elif command -v npm &> /dev/null; then
  npm cache clean --force
fi

echo "✨ Cache cleanup complete!"
echo "You can now run 'npm run dev' for a fresh build" 