#!/bin/bash

# Clear webpack cache specifically
echo "🧹 Clearing webpack cache..."
rm -rf .next/cache/webpack
echo "✅ Webpack cache cleared!"

# Optionally rebuild the cache
read -p "Do you want to start the dev server now? (y/n) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
  echo "🚀 Starting dev server with turbo mode..."
  npm run dev:fast
fi 