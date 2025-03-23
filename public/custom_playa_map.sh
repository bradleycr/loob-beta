#!/bin/bash

# This script helps you add your custom playa map image to the application

echo "===== Custom Playa Map Setup ====="
echo ""

echo "This script will help you place your custom playa map image in the correct location."
echo ""

# Directory check
if [ ! -d "public/images" ]; then
  echo "Creating images directory..."
  mkdir -p public/images
fi

# Check if the placeholder already exists
if [ -f "public/images/playa_map.png" ]; then
  size=$(stat -f%z "public/images/playa_map.png")
  if [ "$size" -lt 1000 ]; then
    echo "Warning: Current playa_map.png file is very small ($size bytes) and might be a placeholder."
  else
    echo "Found existing playa map image (${size} bytes)."
  fi
  echo "The existing map will be replaced with your new image."
  echo ""
fi

# Check if a file path is provided as an argument
if [ $# -eq 0 ]; then
  echo "No playa map image specified as argument."
  echo "Usage: bash custom_playa_map.sh /path/to/your/map-image.png"
  echo ""
  echo "You can use any high-resolution image of the Burning Man map."
  echo "Recommended: Use the official BRC PDF map converted to a PNG file."
  echo "Recommended resolution: At least 2000x2000 pixels"
  echo ""
  echo "If you don't have a map image, we'll create a simple placeholder for testing."
  echo "Would you like to create a placeholder? (y/n)"
  read -r create_placeholder
  
  if [[ "$create_placeholder" =~ ^[Yy] ]]; then
    echo "Creating a simple placeholder..."
    node scripts/create-playa-map.js
    echo ""
    echo "Placeholder created. For a real map, run this script again with a map image path."
    echo "Example: bash custom_playa_map.sh /path/to/your/map-image.png"
    exit 0
  else
    echo "No placeholder created. Please run this script again with a map image path."
    exit 1
  fi
fi

# Check if the file exists
if [ ! -f "$1" ]; then
  echo "Error: The file '$1' does not exist."
  exit 1
fi

# Get file extension
extension="${1##*.}"
extension=$(echo "$extension" | tr '[:upper:]' '[:lower:]')

# Check if it's a valid image format
if [[ "$extension" != "png" && "$extension" != "jpg" && "$extension" != "jpeg" ]]; then
  echo "Error: The file must be a PNG, JPG, or JPEG image."
  echo "Please convert your map to one of these formats."
  exit 1
fi

# Copy the file to the correct location
echo "Copying your map image to public/images/playa_map.png..."

# Use the -f flag to force overwrite if the file already exists
cp -f "$1" public/images/playa_map.png

if [ $? -eq 0 ]; then
  file_size=$(stat -f%z public/images/playa_map.png)
  echo "Success! Your custom playa map has been installed (${file_size} bytes)."
  echo ""
  
  # Check the dimensions if ImageMagick is installed
  if command -v identify &> /dev/null; then
    dimensions=$(identify -format "%wx%h" public/images/playa_map.png)
    echo "Map dimensions: $dimensions"
  else
    echo "Map dimensions: Unknown (ImageMagick not installed)"
  fi
  
  echo ""
  echo "To test your map, start the app in Burning Man mode:"
  echo "npm run dev:burning-man"
  echo ""
  echo "You can now toggle between the regular map and your BRC map using the toggle in the top-right corner."
else
  echo "Error: Failed to copy the file. Please check permissions and try again."
  exit 1
fi

exit 0 