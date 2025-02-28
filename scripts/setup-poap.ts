import * as readline from 'readline';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';

// Load environment variables from .env.local
dotenv.config({ path: '.env.local' });

// Create a mock poapService if we can't load the real one
let poapService: any;

try {
  // Try to import the real service
  const importedService = require('../lib/services/poapService');
  poapService = importedService.poapService;
} catch (error) {
  console.warn('Warning: Could not load poapService, using mock implementation');
  // Create a mock implementation
  poapService = {
    getEvent: async (eventId: string) => {
      console.log(`[MOCK] Getting event with ID: ${eventId}`);
      return {
        id: eventId,
        name: 'Mock POAP Event',
        description: 'This is a mock POAP event for testing',
        start_date: new Date().toISOString().split('T')[0],
        end_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        expiry_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        image_url: 'https://example.com/poap.png',
        city: '',
        country: '',
        virtual_event: true,
        event_url: '',
        from_admin: false,
        private_event: false,
        supply: 100
      };
    },
    requestMintLinks: async (eventId: string, quantity: number) => {
      console.log(`[MOCK] Requesting ${quantity} mint links for event: ${eventId}`);
      return Array(quantity).fill(0).map((_, i) => ({
        id: `link-${i}`,
        qr_hash: `hash-${i}`,
        claimed: false,
        claim_url: `https://poap.xyz/claim/mock-${i}`
      }));
    },
    claimPOAP: async (mintLinkId: string, address: string) => {
      console.log(`[MOCK] Claiming POAP with mint link ${mintLinkId} for address: ${address}`);
      return {
        success: true,
        message: 'POAP claimed successfully (mock)',
        poapId: `poap-${Date.now()}`,
        mintLink: mintLinkId
      };
    }
  };
}

// Create readline interface for user input
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

// Helper function to prompt questions
function prompt(question: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer);
    });
  });
}

// Main setup function
async function setupPOAPDrop() {
  console.log('\n🎭 POAP Drop Setup Wizard 🎭\n');
  
  // Check if POAP API key is set
  if (!process.env.POAP_API_KEY) {
    console.warn('⚠️ Warning: POAP_API_KEY is not set in your .env.local file');
    console.log('You can continue with setup, but you will need to add your POAP API key later');
    
    const shouldContinue = await prompt('Do you want to continue anyway? (y/n): ');
    if (shouldContinue.toLowerCase() !== 'y') {
      console.log('Setup cancelled. Please add your POAP API key to .env.local and try again.');
      rl.close();
      return;
    }
  }
  
  try {
    // Get drop name
    const dropName = await prompt('Enter a name for this drop (e.g. "ETH Denver 2023"): ');
    if (!dropName) {
      console.error('❌ Error: Drop name is required');
      rl.close();
      return;
    }
    
    // Get drop ID
    const dropId = await prompt('Enter the POAP event ID for this drop: ');
    if (!dropId) {
      console.error('❌ Error: Drop ID is required');
      rl.close();
      return;
    }
    
    console.log(`\nVerifying drop ID: ${dropId}...`);
    
    // Verify the drop ID by fetching the event
    try {
      const event = await poapService.getEvent(dropId);
      console.log(`✅ Successfully verified drop: "${event.name}"`);
    } catch (error) {
      console.error('❌ Error: Could not verify drop ID. Please check if the ID is correct.');
      console.error(error);
      
      const shouldContinue = await prompt('Do you want to continue anyway? (y/n): ');
      if (shouldContinue.toLowerCase() !== 'y') {
        console.log('Setup cancelled.');
        rl.close();
        return;
      }
    }
    
    // Create a test script for this drop
    const dropNameSlug = dropName.toLowerCase().replace(/\s+/g, '-');
    const testScriptPath = path.join(__dirname, `test-${dropNameSlug}.ts`);
    
    console.log(`\nCreating test script at: ${testScriptPath}`);
    
    // Create test script content
    const testScriptContent = `import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config({ path: '.env.local' });

// Import poapService with error handling
let poapService: any;

try {
  const importedService = require('../lib/services/poapService');
  poapService = importedService.poapService;
} catch (error) {
  console.error('Error loading poapService:', error);
  process.exit(1);
}

async function test${dropNameSlug.replace(/-/g, '')}POAP() {
  try {
    console.log('🎭 Testing ${dropName} POAP Integration 🎭\\n');
    
    // Load the event
    console.log('Loading event details...');
    const event = await poapService.getEvent('${dropId}');
    console.log(\`Event: \${event.name}\`);
    
    // Request mint links if needed
    console.log('\\nRequesting mint links...');
    const mintLinks = await poapService.requestMintLinks(event.id, 5);
    console.log(\`Received \${mintLinks.length} mint links\`);
    
    // Test claiming a POAP
    if (mintLinks.length > 0) {
      console.log('\\nTesting POAP claim...');
      const testAddress = '0x123456789abcdef123456789abcdef123456789';
      const claimResult = await poapService.claimPOAP(mintLinks[0].id, testAddress);
      console.log(\`Claim result: \${claimResult.success ? 'Success' : 'Failed'}\`);
    }
    
    console.log('\\n✅ Test completed successfully!');
  } catch (error) {
    console.error('❌ Error during test:', error);
  }
}

test${dropNameSlug.replace(/-/g, '')}POAP();
`;
    
    // Write the test script
    fs.writeFileSync(testScriptPath, testScriptContent);
    console.log('✅ Test script created successfully');
    
    // Ask for real Ethereum addresses for testing
    const useRealAddresses = await prompt('Do you want to enter real Ethereum addresses for testing? (y/n): ');
    
    if (useRealAddresses.toLowerCase() === 'y') {
      const addresses = await prompt('Enter comma-separated Ethereum addresses: ');
      
      if (addresses) {
        const addressList = addresses.split(',').map(addr => addr.trim());
        
        // Update the test script with real addresses
        let updatedContent = testScriptContent.replace(
          "const testAddress = '0x123456789abcdef123456789abcdef123456789';",
          `const testAddresses = ${JSON.stringify(addressList, null, 2)};
      const testAddress = testAddresses[0]; // Using the first address for testing`
        );
        
        fs.writeFileSync(testScriptPath, updatedContent);
        console.log('✅ Test script updated with real addresses');
      }
    }
    
    // Create config directory if it doesn't exist
    const configDir = path.join(process.cwd(), 'config');
    if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir);
    }
    
    // Create config file
    const configPath = path.join(configDir, `${dropNameSlug}-poap.json`);
    const configContent = {
      name: dropName,
      eventId: dropId,
      createdAt: new Date().toISOString()
    };
    
    fs.writeFileSync(configPath, JSON.stringify(configContent, null, 2));
    console.log(`✅ Configuration saved to: ${configPath}`);
    
    // Add npm script
    try {
      const packageJsonPath = path.join(process.cwd(), 'package.json');
      const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
      
      // Add the test script to package.json
      packageJson.scripts[`test:${dropNameSlug}`] = `ts-node scripts/test-${dropNameSlug}.ts`;
      
      fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2));
      console.log(`✅ Added npm script: npm run test:${dropNameSlug}`);
    } catch (error) {
      console.error('❌ Error adding npm script:', error);
    }
    
    console.log('\n🎉 Setup completed successfully! 🎉');
    console.log('\nNext steps:');
    console.log(`1. Run the test script: npm run test:${dropNameSlug}`);
    console.log('2. Integrate the POAPMinting component into your app:');
    console.log(`   <POAPMinting dropId="${dropId}" dropName="${dropName}" onClose={() => {}} />`);
    
  } catch (error) {
    console.error('❌ Error during setup:', error);
  } finally {
    rl.close();
  }
}

// Run the setup function
setupPOAPDrop(); 