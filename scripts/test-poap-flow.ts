import { poapService } from '../lib/services/poapService';
import { 
  createPOAPEvent, 
  createPOAPMintLink, 
  getPOAPEventByPOAPId,
  getPOAPMintLink,
  updatePOAPMintLink,
  createPOAPClaim,
  getPOAPClaim,
  updatePOAPClaim,
  uploadPOAPGif
} from '../lib/supabase';
import fs from 'fs';
import path from 'path';
import fetch from 'node-fetch';
import dotenv from 'dotenv';
import axios from 'axios';
import { createCanvas } from 'canvas'; // Use node-canvas instead of browser canvas

// Load environment variables
dotenv.config({ path: '.env.local' });

// Validate environment variables
if (!process.env.POAP_API_KEY) {
  console.error('❌ POAP_API_KEY is not set in .env.local');
  process.exit(1);
}

if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
  console.error('❌ Supabase credentials are not set in .env.local');
  process.exit(1);
}

console.log('🔑 Environment variables loaded successfully');

// Test configuration
const TEST_CONFIG = {
  eventName: `Test Event ${new Date().toISOString()}`,
  eventDescription: 'This is a test event created by the POAP integration test script',
  startDate: new Date().toISOString().split('T')[0], // Today
  endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 7 days from now
  email: 'your-email@example.com', // Replace with your email
  requestedCodes: 5,
  testWalletAddress: '0x123456789012345678901234567890123456789a', // Replace with a real Ethereum address for testing
  testImagePath: path.join(__dirname, '../public/test-poap-image.png') // Path to a test image
};

// Helper function to delay execution
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Test script for the POAP flow with unique GIFs
 * 
 * This script:
 * 1. Creates a test POAP event
 * 2. Requests mint links for the event
 * 3. Generates multiple unique GIFs
 * 4. Claims POAPs with the unique GIFs
 * 5. Verifies that each GIF is unique
 */
async function testPOAPFlow() {
  console.log('Starting POAP flow test with unique GIFs...');
  
  try {
    // 1. Create a test POAP event
    console.log('Creating test POAP event...');
    const eventData = {
      name: 'Test POAP Event - ' + new Date().toISOString(),
      description: 'A test event for the POAP flow with unique GIFs',
      start_date: new Date().toISOString().split('T')[0], // Today
      end_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 7 days from now
      email: 'test@example.com',
      requested_codes: 10,
      virtual_event: true
    };
    
    const event = await poapService.createEvent(eventData);
    console.log(`Event created with ID: ${event.id}`);
    
    // 2. Request mint links for the event
    console.log('Requesting mint links...');
    const mintLinks = await poapService.requestMintLinks(event.id, event.secret, 5);
    console.log(`Received ${mintLinks.links.length} mint links`);
    
    // 3. Generate test frames (simple colored squares)
    console.log('Generating test frames...');
    const frames: string[] = [];
    const colors = ['red', 'green', 'blue', 'yellow', 'purple'];
    
    for (const color of colors) {
      // Create a canvas with a colored square using node-canvas
      const canvas = createCanvas(200, 200);
      const ctx = canvas.getContext('2d');
      
      // Fill with color
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 200, 200);
      
      // Add some text
      ctx.fillStyle = 'white';
      ctx.font = '20px Arial';
      ctx.fillText('POAP Test', 50, 100);
      
      // Convert to data URL
      const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
      frames.push(dataUrl);
    }
    
    // 4. Claim POAPs with unique GIFs for different addresses
    console.log('Claiming POAPs with unique GIFs...');
    const testAddresses = [
      '0x1234567890123456789012345678901234567890',
      '0x2345678901234567890123456789012345678901',
      '0x3456789012345678901234567890123456789012'
    ];
    
    const gifUrls: string[] = [];
    
    for (let i = 0; i < testAddresses.length; i++) {
      const address = testAddresses[i];
      console.log(`Claiming POAP for address: ${address}`);
      
      // Make the claim request
      const response = await axios.post('http://localhost:3000/api/poap/claim', {
        eventId: event.id,
        address,
        frameData: frames,
        delay: 200,
        width: 200,
        height: 200,
        directClaim: true,
        metadata: {
          address,
          timestamp: new Date().toISOString(),
          testIndex: i
        }
      });
      
      if (response.data.success) {
        console.log(`POAP claimed successfully for ${address}`);
        console.log(`GIF URL: ${response.data.data.gifUrl}`);
        
        if (response.data.data.gifUrl) {
          gifUrls.push(response.data.data.gifUrl);
        }
      } else {
        console.error(`Failed to claim POAP for ${address}: ${response.data.message}`);
      }
    }
    
    // 5. Download and compare the GIFs to verify uniqueness
    console.log('Verifying GIF uniqueness...');
    const gifBuffers: Buffer[] = [];
    
    for (let i = 0; i < gifUrls.length; i++) {
      const url = gifUrls[i];
      const response = await axios.get(url, { responseType: 'arraybuffer' });
      const buffer = Buffer.from(response.data);
      
      // Save the GIF to a file for manual inspection
      const outputDir = path.join(__dirname, '../test-output');
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }
      
      fs.writeFileSync(path.join(outputDir, `poap-gif-${i}.gif`), buffer);
      gifBuffers.push(buffer);
    }
    
    // Compare the GIFs
    let allUnique = true;
    for (let i = 0; i < gifBuffers.length; i++) {
      for (let j = i + 1; j < gifBuffers.length; j++) {
        const bufferA = gifBuffers[i];
        const bufferB = gifBuffers[j];
        
        if (bufferA.equals(bufferB)) {
          console.error(`GIFs ${i} and ${j} are identical!`);
          allUnique = false;
        }
      }
    }
    
    if (allUnique) {
      console.log('All GIFs are unique! Test passed.');
    } else {
      console.error('Some GIFs are identical. Test failed.');
    }
    
    console.log('Test completed.');
    
  } catch (error) {
    console.error('Error during POAP flow test:', error);
  }
}

// Run the test
testPOAPFlow().catch(console.error); 