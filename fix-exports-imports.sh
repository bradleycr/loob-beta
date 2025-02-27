#!/bin/bash

echo "Starting to fix exports and imports..."

# Fix app/page.tsx
echo "Fixing app/page.tsx..."
sed -i '' 's/import { useAuth } from .*/import { useGlobalState } from '\''\.\.\/components\/GlobalStateContext'\'';/' app/page.tsx
sed -i '' '/import { useCompanion } from/d' app/page.tsx
sed -i '' '/import { EditEntry } from/d' app/page.tsx

# Fix the case statement to not include EditEntry
sed -i '' '/case '\''EditEntry'\''/,/return <EditEntry \/>;/d' app/page.tsx

# Fix the OfferingProfile import - ensure we're using the right component
echo "Fixing OfferingProfile imports..."
sed -i '' 's/import { OfferingProfile } from .*/import { OfferingProfile } from '\''\.\.\/components\/OfferingProfile'\'';/' app/page.tsx

# Fix the imports in all test files
echo "Fixing test imports..."
find components/__tests__ -name "*.test.tsx" -exec sed -i '' 's/from '\''\.\.\/test\/setup'\''/from '\''\.\.\/\.\.\/test\/setup'\''/g' {} \;

# Convert default exports to named exports in all components
echo "Converting default exports to named exports..."
find components -name "*.tsx" -not -path "*/node_modules/*" -not -path "*/__tests__/*" | while read -r file; do
  # Check if file contains "export default"
  if grep -q "export default" "$file"; then
    component_name=$(basename "$file" .tsx)
    
    # Remove the export default line and update the component declaration
    sed -i '' 's/const '"$component_name"' = /export const '"$component_name"' = /g' "$file"
    sed -i '' '/export default '"$component_name"';/d' "$file"
    
    echo "Fixed export in $file"
  fi
done

# Fix the Offering interface to include createdAt field
echo "Fixing Offering interface..."
sed -i '' '/interface Offering {/,/}/ s/}/  createdAt?: string;\n}/' components/OfferingProfile.tsx

echo "All exports and imports fixed!" 