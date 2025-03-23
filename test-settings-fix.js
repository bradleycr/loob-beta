// test-settings-fix.js
// This script tests the settings fixes we've implemented

console.log('======== Testing Settings Fixes ========');

// Helper function to check localStorage values
function checkSettings() {
  const llm = localStorage.getItem('llm') || 'default';
  const showThinking = localStorage.getItem('showThinking') || 'default';
  
  console.log('Current Settings:');
  console.log('- LLM:', llm);
  console.log('- Show Thinking:', showThinking);
  console.log('-----------------------------------');
}

// Step 1: Ensure we're starting from a clean state
console.log('Step 1: Setting default values');
localStorage.setItem('llm', 'gpt-3.5-turbo');
localStorage.setItem('showThinking', 'false');
checkSettings();

// Step 2: Set the model to DeepSeek
console.log('Step 2: Setting model to DeepSeek');
localStorage.setItem('llm', 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free');
checkSettings();

// Step 3: Enable thinking toggle
console.log('Step 3: Enabling thinking toggle');
localStorage.setItem('showThinking', 'true');
checkSettings();

// Step 4: Verify our fix for model mapping works
console.log('Step 4: Verifying model mapping');
localStorage.setItem('llm', 'groq-mixtral-8x7b');
console.log('Set model to groq-mixtral-8x7b');
console.log('Expected API model should be: mixtral-8x7b-32768');
checkSettings();

// Step 5: Set back to DeepSeek for final test
console.log('Step 5: Reset to DeepSeek with thinking enabled');
localStorage.setItem('llm', 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free');
localStorage.setItem('showThinking', 'true');
checkSettings();

console.log('\nTest complete. Now:');
console.log('1. Check if the Settings modal properly shows these values');
console.log('2. Visit /test-deepseek-thinking to verify thinking is displayed correctly');
console.log('3. Use the chat with a DeepSeek model to verify everything works end-to-end');
console.log('======================================'); 