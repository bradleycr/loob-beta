import * as dotenv from 'dotenv';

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

async function testethdenver2025POAP() {
  try {
    console.log('🎭 Testing Eth Denver 2025 POAP Integration 🎭\n');
    
    // Load the event
    console.log('Loading event details...');
    const event = await poapService.getEvent('186179');
    console.log(`Event: ${event.name}`);
    
    // Request mint links if needed
    console.log('\nRequesting mint links...');
    const mintLinks = await poapService.requestMintLinks(event.id, 5);
    console.log(`Received ${mintLinks.length} mint links`);
    
    // Test claiming a POAP
    if (mintLinks.length > 0) {
      console.log('\nTesting POAP claim...');
      const testAddress = '0x123456789abcdef123456789abcdef123456789';
      const claimResult = await poapService.claimPOAP(mintLinks[0].id, testAddress);
      console.log(`Claim result: ${claimResult.success ? 'Success' : 'Failed'}`);
    }
    
    console.log('\n✅ Test completed successfully!');
  } catch (error) {
    console.error('❌ Error during test:', error);
  }
}

testethdenver2025POAP();
