#!/bin/bash

# Script to fix incorrect import paths in test files
# This script updates imports from './ComponentName' to '../ComponentName'

cd components/__tests__

# Get all test files
test_files=$(find . -name "*.test.tsx")

for file in $test_files; do
  echo "Processing $file..."
  
  # Extract component name from test file name
  component_name=$(basename "$file" .test.tsx)
  
  # Check if the file imports from "./ComponentName" and fix it
  if grep -q "from './$component_name'" "$file"; then
    echo "  - Fixing import in $file"
    sed -i '' "s|from './$component_name'|from '../$component_name'|g" "$file"
  fi
done

echo "Done fixing import paths!" 