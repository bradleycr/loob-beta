#!/usr/bin/env node

/**
 * Script to fix incorrect imports in components and test files
 * This script analyzes all components to determine if they use named or default exports
 * and then updates imports accordingly in other files.
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Directories to scan
const COMPONENTS_DIR = path.resolve(__dirname, '../components');
const TESTS_DIR = path.resolve(__dirname, '../components/__tests__');

// Map to store component export types
const componentExports = new Map();

// Helper function to read files
function readFile(filePath) {
  return fs.readFileSync(filePath, 'utf8');
}

// Helper function to write to files
function writeFile(filePath, content) {
  fs.writeFileSync(filePath, content, 'utf8');
}

// Analyze components to determine export type
function analyzeComponentExports() {
  console.log('Analyzing component exports...');
  const files = fs.readdirSync(COMPONENTS_DIR);
  
  files.forEach(file => {
    if (!file.endsWith('.tsx') || file.startsWith('.')) return;
    
    const filePath = path.join(COMPONENTS_DIR, file);
    const content = readFile(filePath);
    const componentName = file.replace('.tsx', '');
    
    // Check for named export pattern
    const hasNamedExport = content.includes(`export const ${componentName}`);
    
    // Check for default export pattern
    const hasDefaultExport = content.includes(`export default ${componentName}`) || 
                             content.includes(`export default function ${componentName}`);
    
    if (hasNamedExport) {
      componentExports.set(componentName, 'named');
      console.log(`${componentName}: Named export`);
    } else if (hasDefaultExport) {
      componentExports.set(componentName, 'default');
      console.log(`${componentName}: Default export`);
    } else {
      console.log(`${componentName}: Could not determine export type`);
    }
  });
}

// Fix imports in components
function fixComponentImports() {
  console.log('\nFixing component imports...');
  const files = fs.readdirSync(COMPONENTS_DIR);
  
  files.forEach(file => {
    if (!file.endsWith('.tsx') || file.startsWith('.')) return;
    
    const filePath = path.join(COMPONENTS_DIR, file);
    let content = readFile(filePath);
    let hasChanges = false;
    
    // Check each import
    componentExports.forEach((exportType, componentName) => {
      const defaultImportPattern = new RegExp(`import ${componentName} from ['"]\\./(?:${componentName}|[^"']*)["']`, 'g');
      const namedImportPattern = new RegExp(`import { ${componentName} } from ['"]\\./(?:${componentName}|[^"']*)["']`, 'g');
      
      if (exportType === 'named' && defaultImportPattern.test(content)) {
        // Convert default import to named import
        content = content.replace(
          defaultImportPattern,
          `import { ${componentName} } from './$1'`
        );
        hasChanges = true;
      } else if (exportType === 'default' && namedImportPattern.test(content)) {
        // Convert named import to default import
        content = content.replace(
          namedImportPattern,
          `import ${componentName} from './$1'`
        );
        hasChanges = true;
      }
    });
    
    if (hasChanges) {
      writeFile(filePath, content);
      console.log(`Updated imports in ${file}`);
    }
  });
}

// Fix imports in test files
function fixTestImports() {
  console.log('\nFixing test imports...');
  
  if (!fs.existsSync(TESTS_DIR)) {
    console.log('Test directory not found, skipping test files');
    return;
  }
  
  const files = fs.readdirSync(TESTS_DIR);
  
  files.forEach(file => {
    if (!file.endsWith('.test.tsx')) return;
    
    const filePath = path.join(TESTS_DIR, file);
    let content = readFile(filePath);
    let hasChanges = false;
    
    // Extract component name from test file name
    const componentName = file.replace('.test.tsx', '');
    const exportType = componentExports.get(componentName);
    
    if (!exportType) {
      console.log(`Could not determine export type for ${componentName}, skipping test file`);
      return;
    }
    
    const defaultImportPattern = new RegExp(`import ${componentName} from ['"]\\.\\./${componentName}["']`, 'g');
    const namedImportPattern = new RegExp(`import { ${componentName} } from ['"]\\.\\./${componentName}["']`, 'g');
    
    if (exportType === 'named' && defaultImportPattern.test(content)) {
      // Convert default import to named import
      content = content.replace(
        defaultImportPattern,
        `import { ${componentName} } from '../${componentName}'`
      );
      hasChanges = true;
    } else if (exportType === 'default' && namedImportPattern.test(content)) {
      // Convert named import to default import
      content = content.replace(
        namedImportPattern,
        `import ${componentName} from '../${componentName}'`
      );
      hasChanges = true;
    }
    
    if (hasChanges) {
      writeFile(filePath, content);
      console.log(`Updated imports in ${file}`);
    }
  });
}

// Fix renderWithProviders imports in test files
function fixRenderWithProvidersImports() {
  console.log('\nFixing renderWithProviders imports in test files...');
  
  if (!fs.existsSync(TESTS_DIR)) {
    console.log('Test directory not found, skipping');
    return;
  }
  
  const files = fs.readdirSync(TESTS_DIR);
  
  files.forEach(file => {
    if (!file.endsWith('.test.tsx')) return;
    
    const filePath = path.join(TESTS_DIR, file);
    let content = readFile(filePath);
    
    // Check for incorrect imports of renderWithProviders
    const incorrectImport = /from ['"]\.\.\/test\/setup['"]/g;
    if (incorrectImport.test(content)) {
      content = content.replace(
        incorrectImport,
        `from '../../test/setup'`
      );
      writeFile(filePath, content);
      console.log(`Updated renderWithProviders import in ${file}`);
    }
  });
}

// Main execution
function main() {
  console.log('Starting import fix script...');
  analyzeComponentExports();
  fixComponentImports();
  fixTestImports();
  fixRenderWithProvidersImports();
  console.log('\nImport fixes completed!');
}

main(); 