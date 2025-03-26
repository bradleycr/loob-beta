#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const glob = require('glob');

// Browser APIs that indicate a component should be marked as 'use client'
const BROWSER_APIS = [
  'window', 
  'document', 
  'navigator',
  'localStorage',
  'sessionStorage',
  'MediaRecorder',
  'getUserMedia',
  'addEventListener(',
  'removeEventListener(',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'fetch(',
  'XMLHttpRequest',
  'Audio(',
  'new Audio',
  'performance',
  'ResizeObserver',
  'IntersectionObserver',
  'MutationObserver',
  'WebSocket'
];

// Libraries that are likely client-only
const BROWSER_LIBS = [
  'three',
  'babylonjs',
  'p5',
  'd3',
  'chart.js',
  'mapbox-gl',
  'maplibre-gl',
  'html2canvas',
  'dat.gui',
  'tensorflow',
  'MediaRecorder',
  'react-p5-wrapper',
  'react-webcam',
  'react-chartjs-2',
  '@react-three/fiber',
  '@react-three/drei',
  '@tensorflow',
  'canvas'
];

// Check if the file already has 'use client' directive
function hasUseClientDirective(content) {
  const firstLine = content.trim().split('\n')[0].trim();
  return firstLine === "'use client';" || firstLine === '"use client";';
}

// Check if the file might need a 'use client' directive
function mightNeedUseClient(content) {
  // Check for browser APIs
  const hasBrowserAPI = BROWSER_APIS.some(api => content.includes(api));
  
  // Check for browser libraries
  const hasBrowserLib = BROWSER_LIBS.some(lib => {
    return content.includes(`from '${lib}'`) || 
           content.includes(`from "${lib}"`) ||
           content.includes(`require('${lib}')`) ||
           content.includes(`require("${lib}")`);
  });
  
  // Check for event handlers (onClick, onChange, etc.)
  const hasEventHandlers = /on[A-Z][a-zA-Z]+\s*=/.test(content);
  
  // Check for hooks that suggest client-side code
  const hasClientHooks = content.includes('useEffect') || 
                         content.includes('useState') || 
                         content.includes('useRef') ||
                         content.includes('useCallback') ||
                         content.includes('useMemo');
  
  return hasBrowserAPI || hasBrowserLib || (hasEventHandlers && hasClientHooks);
}

// Analyze a component file
function analyzeFile(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const alreadyHasDirective = hasUseClientDirective(content);
    const probablyNeedsDirective = mightNeedUseClient(content);
    
    return {
      filePath,
      alreadyHasDirective,
      probablyNeedsDirective,
      needsUpdate: probablyNeedsDirective && !alreadyHasDirective
    };
  } catch (error) {
    console.error(`Error analyzing ${filePath}:`, error.message);
    return { filePath, error: error.message };
  }
}

// Main function to scan the codebase
async function scanCodebase() {
  const componentPatterns = [
    'components/**/*.tsx',
    'components/**/*.jsx',
    'app/**/*.tsx',
    'app/**/*.jsx',
    // Add other patterns as needed
  ];
  
  const files = [];
  for (const pattern of componentPatterns) {
    const matches = glob.sync(pattern);
    files.push(...matches);
  }
  
  console.log(`\nScanning ${files.length} component files for React 19 compatibility...\n`);
  
  const results = [];
  for (const file of files) {
    results.push(analyzeFile(file));
  }
  
  // Files that need updating
  const needsUpdate = results.filter(r => r.needsUpdate);
  
  console.log('===============================================');
  console.log('React 19 Compatibility Report');
  console.log('===============================================');
  console.log(`Total components scanned: ${results.length}`);
  console.log(`Already has 'use client' directive: ${results.filter(r => r.alreadyHasDirective).length}`);
  console.log(`Needs 'use client' directive: ${needsUpdate.length}`);
  console.log('===============================================\n');
  
  if (needsUpdate.length > 0) {
    console.log('Components that need to be updated with "use client" directive:');
    needsUpdate.forEach(file => {
      console.log(`- ${file.filePath}`);
    });
    console.log('\nTo update these files, run: node scripts/react19-compatibility.js --fix');
  } else {
    console.log('✅ All components are compatible with React 19 Server Components!');
  }
}

// Function to fix identified components
function fixComponents() {
  const componentPatterns = [
    'components/**/*.tsx',
    'components/**/*.jsx',
    'app/**/*.tsx',
    'app/**/*.jsx',
    // Add other patterns as needed
  ];
  
  const files = [];
  for (const pattern of componentPatterns) {
    const matches = glob.sync(pattern);
    files.push(...matches);
  }
  
  console.log(`\nScanning ${files.length} component files for React 19 compatibility...\n`);
  
  const results = [];
  for (const file of files) {
    results.push(analyzeFile(file));
  }
  
  // Files that need updating
  const needsUpdate = results.filter(r => r.needsUpdate);
  
  if (needsUpdate.length > 0) {
    console.log(`Adding 'use client' directive to ${needsUpdate.length} components...\n`);
    
    let updated = 0;
    for (const file of needsUpdate) {
      try {
        const content = fs.readFileSync(file.filePath, 'utf8');
        const updatedContent = "'use client';\n\n" + content;
        fs.writeFileSync(file.filePath, updatedContent, 'utf8');
        console.log(`✅ Updated: ${file.filePath}`);
        updated++;
      } catch (error) {
        console.error(`❌ Error updating ${file.filePath}:`, error.message);
      }
    }
    
    console.log(`\nSuccessfully updated ${updated}/${needsUpdate.length} components.`);
    
    if (updated > 0) {
      console.log('\nNext steps:');
      console.log('1. Check the modified files to ensure the "use client" directive is appropriate');
      console.log('2. Consider using the ClientOnly component for components that use browser APIs');
      console.log('3. Run the build process to verify the changes fixed the issues');
    }
  } else {
    console.log('✅ No components need updating!');
  }
}

// Parse command line arguments
const args = process.argv.slice(2);
if (args.includes('--fix')) {
  fixComponents();
} else {
  scanCodebase();
} 