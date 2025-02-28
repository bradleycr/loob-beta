#!/usr/bin/env node

/**
 * This script runs a single test file with a timeout to help diagnose hanging tests.
 * Usage: node scripts/run-single-test.js <test-file-path>
 * Example: node scripts/run-single-test.js components/__tests__/Header.test.tsx
 */

const { spawn } = require('child_process');
const path = require('path');

// Get the test file path from command line arguments
const testFilePath = process.argv[2];

if (!testFilePath) {
  console.error('Please provide a test file path');
  console.error('Usage: node scripts/run-single-test.js <test-file-path>');
  process.exit(1);
}

// Set a timeout for the test process (in milliseconds)
const TEST_TIMEOUT = 30000; // 30 seconds

console.log(`Running test: ${testFilePath}`);
console.log(`Timeout set to ${TEST_TIMEOUT / 1000} seconds`);

// Spawn the Jest process
const jestProcess = spawn('npx', ['jest', testFilePath, '--no-cache', '--detectOpenHandles', '--forceExit'], {
  stdio: 'inherit',
  shell: true
});

// Set a timeout to kill the process if it hangs
const timeoutId = setTimeout(() => {
  console.error('\n\nTest timed out after', TEST_TIMEOUT / 1000, 'seconds');
  jestProcess.kill('SIGTERM');
  
  // Give it a moment to clean up, then force kill if needed
  setTimeout(() => {
    if (!jestProcess.killed) {
      console.error('Forcing process termination...');
      jestProcess.kill('SIGKILL');
    }
  }, 2000);
}, TEST_TIMEOUT);

// Handle process exit
jestProcess.on('exit', (code, signal) => {
  clearTimeout(timeoutId);
  
  if (signal) {
    console.log(`Test process was killed with signal: ${signal}`);
    process.exit(1);
  } else {
    console.log(`Test process exited with code: ${code}`);
    process.exit(code);
  }
});

// Handle process errors
jestProcess.on('error', (err) => {
  clearTimeout(timeoutId);
  console.error('Failed to start test process:', err);
  process.exit(1);
}); 