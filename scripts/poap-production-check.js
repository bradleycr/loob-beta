#!/usr/bin/env node

/**
 * POAP Production Readiness Check
 * 
 * This script performs a series of checks to verify that the POAP integration
 * is ready for production deployment.
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// Load environment variables
dotenv.config({ path: '.env.local' });

// ANSI color codes for output formatting
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m'
};

// Helper functions
const log = (message, color = colors.white) => console.log(`${color}${message}${colors.reset}`);
const success = (message) => log(`✅ ${message}`, colors.green);
const warning = (message) => log(`⚠️ ${message}`, colors.yellow);
const error = (message) => log(`❌ ${message}`, colors.red);
const info = (message) => log(`ℹ️ ${message}`, colors.blue);
const header = (message) => log(`\n${colors.bright}${colors.cyan}${message}${colors.reset}\n`);

// Track overall status
let allPassed = true;
const failures = [];

// Run a command and return its output and success status
const runCommand = (command, errorMessage) => {
  try {
    const output = execSync(command, { encoding: 'utf8' });
    return { success: true, output };
  } catch (err) {
    error(errorMessage || `Failed to run command: ${command}`);
    error(err.message);
    allPassed = false;
    failures.push(errorMessage || `Command failed: ${command}`);
    return { success: false, output: err.message };
  }
};

// Check if a file exists
const fileExists = (filePath) => {
  try {
    return fs.existsSync(filePath);
  } catch (err) {
    return false;
  }
};

// Start the checks
header('POAP PRODUCTION READINESS CHECK');
info('Running checks to verify POAP integration is ready for production...');

// Check 1: Environment Variables
header('1. Environment Variables');
const requiredEnvVars = [
  'POAP_API_KEY',
  'POAP_API_URL',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY'
];

requiredEnvVars.forEach(envVar => {
  if (process.env[envVar]) {
    success(`${envVar} is set`);
  } else {
    error(`${envVar} is not set`);
    allPassed = false;
    failures.push(`Missing environment variable: ${envVar}`);
  }
});

// Check 2: Required Files
header('2. Required Files');
const requiredFiles = [
  'app/api/poap/event/route.ts',
  'app/api/poap/claim/route.ts',
  'app/api/poap/gif/route.ts',
  'lib/services/poapService.ts',
  'components/POAPMinting.tsx',
  'supabase/migrations/20250227110055_create_poap_tables.sql'
];

requiredFiles.forEach(file => {
  if (fileExists(file)) {
    success(`${file} exists`);
  } else {
    error(`${file} does not exist`);
    allPassed = false;
    failures.push(`Missing required file: ${file}`);
  }
});

// Check 3: Run Tests
header('3. Running Tests');
info('Running POAP unit tests...');
const unitTestResult = runCommand('npm test -- app/api/__tests__/poap.test.ts', 'POAP unit tests failed');
if (unitTestResult.success) {
  success('POAP unit tests passed');
} else {
  error('POAP unit tests failed');
  allPassed = false;
  failures.push('POAP unit tests failed');
}

info('Running POAP integration tests...');
const integrationTestResult = runCommand('npm test -- app/api/__tests__/poap-integration.test.ts', 'POAP integration tests failed');
if (integrationTestResult.success) {
  success('POAP integration tests passed');
  // Warn about console errors if present
  if (integrationTestResult.output && integrationTestResult.output.includes('console.error')) {
    warning('Integration tests passed but contain console errors - this is expected for error handling tests');
  }
} else {
  error('POAP integration tests failed');
  allPassed = false;
  failures.push('POAP integration tests failed');
}

// Check 4: Create Test Image
header('4. Test Image');
info('Creating test POAP image...');
if (!fileExists('public/test-poap-image.png')) {
  const imageOutput = runCommand('npm run create-test-image', 'Failed to create test POAP image');
  if (imageOutput) {
    success('Test POAP image created successfully');
  }
} else {
  success('Test POAP image already exists');
}

// Check 5: Supabase Tables
header('5. Supabase Tables');
info('Checking Supabase migration file...');
if (fileExists('supabase/migrations/20250227110055_create_poap_tables.sql')) {
  const migrationContent = fs.readFileSync('supabase/migrations/20250227110055_create_poap_tables.sql', 'utf8');
  if (migrationContent.includes('poap_events') && 
      migrationContent.includes('poap_mint_links') && 
      migrationContent.includes('poap_claims')) {
    success('Supabase migration file contains required tables');
  } else {
    warning('Supabase migration file may not contain all required tables');
  }
} else {
  warning('Supabase migration file not found');
}

// Check 6: API Endpoints
header('6. API Endpoints');
const apiEndpoints = [
  'app/api/poap/event/route.ts',
  'app/api/poap/claim/route.ts',
  'app/api/poap/gif/route.ts'
];

apiEndpoints.forEach(endpoint => {
  if (fileExists(endpoint)) {
    const content = fs.readFileSync(endpoint, 'utf8');
    if (content.includes('export async function POST') || content.includes('export async function GET')) {
      success(`${endpoint} contains required HTTP methods`);
    } else {
      warning(`${endpoint} may not contain required HTTP methods`);
    }
  }
});

// Check 7: UI Components
header('7. UI Components');
if (fileExists('components/POAPMinting.tsx')) {
  const content = fs.readFileSync('components/POAPMinting.tsx', 'utf8');
  if (content.includes('QRCode') && content.includes('webcam')) {
    success('POAPMinting component contains required features');
  } else {
    warning('POAPMinting component may not contain all required features');
  }
} else {
  error('POAPMinting component not found');
  allPassed = false;
  failures.push('Missing POAPMinting component');
}

// Check 8: Dependencies
header('8. Dependencies');
const requiredDependencies = [
  'canvas',
  'react-qr-code',
  'react-webcam'
];

const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
requiredDependencies.forEach(dep => {
  if (packageJson.dependencies[dep]) {
    success(`${dep} is installed (${packageJson.dependencies[dep]})`);
  } else {
    error(`${dep} is not installed`);
    allPassed = false;
    failures.push(`Missing dependency: ${dep}`);
  }
});

// Final Summary
header('SUMMARY');
if (allPassed) {
  success('All checks passed! The POAP integration is ready for production.');
} else {
  error('Some checks failed. Please address the following issues:');
  failures.forEach((failure, index) => {
    error(`${index + 1}. ${failure}`);
  });
}

// Next Steps
header('NEXT STEPS');
info('1. Run the full end-to-end test: npm run test:poap');
info('2. Deploy to a staging environment for final testing');
info('3. Monitor the application in staging before promoting to production');
info('4. Set up monitoring and alerts for the POAP integration in production');

// Exit with appropriate code
process.exit(allPassed ? 0 : 1); 