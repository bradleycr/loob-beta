// optimize-build.js
const fs = require('fs');
const path = require('path');
const { promisify } = require('util');
const exec = promisify(require('child_process').exec);

const SIZE_OUTPUT_FILE = path.join(__dirname, '../build-analysis.json');

async function analyzeBuildSize() {
  console.log('🔍 Analyzing build size...');
  
  try {
    await exec('npm run analyze');
    console.log('✅ Build analysis complete.');
  } catch (error) {
    console.error('❌ Error analyzing build:', error.message);
  }
}

async function runOptimization() {
  console.log('🚀 Starting build optimization');
  
  // Remove unused development/testing components
  const componentsToRemove = [
    'ExampleComponent.tsx',
    'PlayaMapButton.tsx'
  ];
  
  // Check and remove if they exist
  for (const component of componentsToRemove) {
    const componentPath = path.join(__dirname, '../components', component);
    if (fs.existsSync(componentPath)) {
      console.log(`Removing unused component: ${component}`);
      fs.unlinkSync(componentPath);
    }
  }
  
  // Perform the build analysis
  await analyzeBuildSize();
  
  console.log('✨ Optimization complete! You can now run the standard build process.');
}

runOptimization().catch(console.error); 