#!/usr/bin/env node

/**
 * This script checks for React 19 compatibility for key dependencies
 * Run with: node scripts/check-react19-deps.js
 */

const https = require('https');
const packageJson = require('../package.json');

const CRITICAL_DEPS = [
  '@react-leaflet/core',
  'react-leaflet',
  '@react-three/fiber',
  '@react-three/drei',
  '@testing-library/react',
  'next',
  '@clerk/nextjs',
  'framer-motion'
];

function getPackageInfo(packageName) {
  return new Promise((resolve, reject) => {
    https.get(`https://registry.npmjs.org/${packageName}`, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          const packageData = JSON.parse(data);
          resolve(packageData);
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', (err) => {
      reject(err);
    });
  });
}

function checkReact19Compatibility(packageData, currentVersion) {
  const latestVersion = packageData['dist-tags']?.latest;
  if (!latestVersion) return { compatible: false, reason: 'No latest version found' };
  
  const latestVersionInfo = packageData.versions?.[latestVersion];
  if (!latestVersionInfo) return { compatible: false, reason: 'Version info not found' };
  
  const peerDeps = latestVersionInfo.peerDependencies || {};
  
  // Check if React peer dependency includes React 19
  if (peerDeps.react) {
    const reactRange = peerDeps.react;
    const supports19 = reactRange.includes('19') || 
                        reactRange.includes('^18') || 
                        reactRange.includes('>=18');
    
    return { 
      compatible: supports19, 
      currentVersion, 
      latestVersion,
      reactRange: peerDeps.react,
      reason: supports19 ? 'Compatible with React 19' : 'Peer dependency requires React <19'
    };
  }
  
  // If no React peer dependency, assume it's compatible
  return { compatible: true, currentVersion, latestVersion, reason: 'No React peer dependency' };
}

async function main() {
  console.log('Checking React 19 compatibility for key dependencies...\n');
  console.log('Current React version:', packageJson.dependencies.react);
  console.log('-------------------------------------------------------\n');
  
  for (const dep of CRITICAL_DEPS) {
    try {
      const currentVersion = packageJson.dependencies[dep] || packageJson.devDependencies[dep] || 'Not installed';
      if (currentVersion === 'Not installed') {
        console.log(`${dep}: Not installed in package.json`);
        continue;
      }
      
      const packageData = await getPackageInfo(dep);
      const compatibility = checkReact19Compatibility(packageData, currentVersion);
      
      console.log(`${dep}:`);
      console.log(`  Current version: ${compatibility.currentVersion}`);
      console.log(`  Latest version: ${compatibility.latestVersion}`);
      if (compatibility.reactRange) {
        console.log(`  React peer dependency: ${compatibility.reactRange}`);
      }
      console.log(`  React 19 compatible: ${compatibility.compatible ? 'Yes' : 'No'}`);
      console.log(`  Reason: ${compatibility.reason}`);
      console.log('');
    } catch (error) {
      console.error(`Error checking ${dep}:`, error.message);
    }
  }
  
  console.log('-------------------------------------------------------');
  console.log('To upgrade to React 19, all these dependencies must be compatible.');
  console.log('Check for updates regularly as package maintainers add React 19 support.');
}

main().catch(console.error); 