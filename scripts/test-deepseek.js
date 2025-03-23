// Script to test DeepSeek model integration
const { exec } = require('child_process');
const path = require('path');

console.log('🧪 Running DeepSeek model test...');

// Get the path to ts-node
const testScriptPath = path.resolve(__dirname, '../app/api/chat/test-deepseek.ts');

// Execute the test using ts-node
const command = `npx ts-node ${testScriptPath}`;

const child = exec(command);

// Log the output
child.stdout.on('data', (data) => {
  console.log(data.toString());
});

child.stderr.on('data', (data) => {
  console.error(`Error: ${data.toString()}`);
});

child.on('close', (code) => {
  if (code === 0) {
    console.log('✅ DeepSeek test completed successfully');
  } else {
    console.error(`❌ Test exited with code ${code}`);
  }
}); 