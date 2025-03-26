#!/usr/bin/env node

/**
 * This script upgrades the project to React 19 and updates all critical dependencies
 * Run with: node scripts/upgrade-to-react19.js
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Define the packages to upgrade in the correct order
const PACKAGES_TO_UPGRADE = [
  // First update critical dependencies that need to be compatible with React 19
  '@react-leaflet/core@3.0.0', 
  'react-leaflet@5.0.0',
  '@react-three/fiber@9.1.0',
  '@react-three/drei@10.0.5',
  'framer-motion@12.6.2',
  '@testing-library/react@16.2.0',
  
  // Then update React itself
  'react@19.0.0',
  'react-dom@19.0.0',
  
  // Update React types
  '@types/react@19.0.0',
  '@types/react-dom@19.0.0'
];

// Execute a command and print the output
function runCommand(command) {
  console.log(`\n> ${command}`);
  try {
    execSync(command, { stdio: 'inherit' });
    return true;
  } catch (error) {
    console.error(`Command failed: ${command}`);
    console.error(error.message);
    return false;
  }
}

// Main upgrade function
async function upgrade() {
  console.log('🚀 Starting React 19 upgrade process...\n');
  
  // Clean cache and node_modules
  console.log('🧹 Cleaning cache...');
  runCommand('rm -rf .next');
  runCommand('rm -rf node_modules/.cache');
  
  // Install packages with --force to override peer dependency conflicts
  console.log('\n📦 Installing React 19 and compatible dependencies...');
  const installCommand = `npm install ${PACKAGES_TO_UPGRADE.join(' ')} --force`;
  const installSuccess = runCommand(installCommand);
  
  if (!installSuccess) {
    console.error('\n❌ Installation failed. You may need to resolve peer dependency conflicts manually.');
    process.exit(1);
  }
  
  // Run React 19 compatibility fixes
  console.log('\n🔍 Running React 19 compatibility fixes...');
  runCommand('npm run react19:fix');
  
  // Clear build cache
  console.log('\n🧹 Clearing build cache for a fresh start...');
  runCommand('npm run clean');
  
  console.log('\n✅ React 19 upgrade process completed!');
  console.log('\nNext steps:');
  console.log('1. Run npm run dev to check if your application works correctly');
  console.log('2. Address any warnings or errors that appear in the console');
  console.log('3. If you encounter issues, you may need to manually update some component code');
}

// Run the upgrade function
upgrade().catch(error => {
  console.error('An error occurred during the upgrade process:', error);
  process.exit(1);
}); 