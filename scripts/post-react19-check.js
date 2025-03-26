#!/usr/bin/env node

/**
 * This script checks for common React 19 issues and provides helpful messages
 * Run with: node scripts/post-react19-check.js
 */

const fs = require('fs');
const path = require('path');
const glob = require('glob');

// Patterns that might cause issues in React 19
const ISSUE_PATTERNS = [
  { 
    pattern: /useLayoutEffect/g, 
    message: "useLayoutEffect doesn't work in SSR - consider using useIsomorphicLayoutEffect"
  },
  { 
    pattern: /ReactDOM\.render/g, 
    message: "ReactDOM.render is deprecated - use ReactDOM.createRoot instead"
  },
  { 
    pattern: /componentWill(Mount|Update|ReceiveProps)/g, 
    message: "Legacy lifecycle methods are deprecated - update to use modern alternatives"
  },
  { 
    pattern: /findDOMNode/g, 
    message: "findDOMNode is deprecated - use refs instead"
  },
  {
    pattern: /React\.createClass/g,
    message: "createClass is deprecated - use class or function components instead"
  }
];

// Files to ignore
const IGNORE_PATHS = [
  '**/node_modules/**',
  '**/jest.setup.js',
  '**/useIsomorphicLayoutEffect.ts',
  '**/.next/**',
  '**/coverage/**',
  '**/\\.git/**',
  '**/post-react19-check.js',
  '**/dist/**',
  '**/build/**'
];

// Get all JS/TS/TSX/JSX files
const getAllFiles = () => {
  return glob.sync('**/*.{js,jsx,ts,tsx}', {
    ignore: IGNORE_PATHS
  });
};

// Check a file for potential issues
const checkFile = (filePath) => {
  const content = fs.readFileSync(filePath, 'utf8');
  const issues = [];

  for (const { pattern, message } of ISSUE_PATTERNS) {
    const matches = content.match(pattern);
    if (matches) {
      issues.push({
        pattern: pattern.source,
        count: matches.length,
        message
      });
    }
  }

  return issues;
};

// Main function
const main = () => {
  console.log('🔍 Checking for potential React 19 issues...\n');
  
  const files = getAllFiles();
  console.log(`Scanning ${files.length} files...\n`);
  
  let totalIssues = 0;
  const issuesByFile = {};
  
  for (const file of files) {
    const issues = checkFile(file);
    if (issues.length > 0) {
      issuesByFile[file] = issues;
      totalIssues += issues.length;
    }
  }
  
  console.log('==================================================');
  console.log(`Found ${totalIssues} potential issues in ${Object.keys(issuesByFile).length} files`);
  console.log('==================================================\n');
  
  if (totalIssues > 0) {
    // Print issues by file
    for (const [file, issues] of Object.entries(issuesByFile)) {
      console.log(`\x1b[1m${file}\x1b[0m`);
      for (const issue of issues) {
        console.log(`  - \x1b[33m${issue.pattern}\x1b[0m (${issue.count} occurrences)`);
        console.log(`    \x1b[36m${issue.message}\x1b[0m`);
      }
      console.log('');
    }
    
    console.log('\x1b[33mRecommendations:\x1b[0m');
    console.log('1. Use the ClientOnly component for code that uses browser APIs');
    console.log('2. Replace useLayoutEffect with useIsomorphicLayoutEffect');
    console.log('3. Update legacy lifecycle methods to their modern equivalents');
    console.log('4. Use createRoot instead of ReactDOM.render');
  } else {
    console.log('\x1b[32m✓ No common React 19 issues found!\x1b[0m');
  }
};

main(); 