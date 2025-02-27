#!/bin/bash

echo "Fixing duplicate export keywords..."

# Find files with duplicate export keywords and fix them
find components -name "*.tsx" -exec grep -l "export export" {} \; | while read -r file; do
  echo "Fixing $file..."
  sed -i '' 's/export export/export/g' "$file"
done

echo "All duplicate exports fixed!" 