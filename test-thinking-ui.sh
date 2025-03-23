#!/bin/bash

# Open the test HTML file in the default browser
echo "Opening test-think-ui.html in your default browser..."

# Determine the OS and open the file accordingly
if [[ "$OSTYPE" == "darwin"* ]]; then
  # macOS
  open test-think-ui.html
elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
  # Linux
  xdg-open test-think-ui.html
elif [[ "$OSTYPE" == "msys" || "$OSTYPE" == "win32" ]]; then
  # Windows
  start test-think-ui.html
else
  echo "Unable to determine OS type. Please open the file manually."
  exit 1
fi

echo "Test page launched. Check your browser window."
echo "Press Ctrl+C to exit."

# Wait for user to press Ctrl+C
trap "echo 'Test ended.'; exit 0" INT
while true; do sleep 1; done 