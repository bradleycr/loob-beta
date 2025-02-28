import { poapService } from '../lib/services/poapService';
import axios from 'axios';
import { createCanvas } from 'canvas';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config({ path: '.env.local' });

// ETH Denver event ID - REPLACE THIS with the ID from Anita
const ETH_DENVER_EVENT_ID = 'REPLACE_WITH_EVENT_ID_FROM_ANITA';

// Test wallet addresses - you can replace these with real addresses
const TEST_ADDRESSES = [
  '0x1234567890123456789012345678901234567890',
  '0x2345678901234567890123456789012345678901',
];

/**
 * Generate test frames for GIF creation
 */
async function generateTestFrames() {
  console.log('Generating test frames...');
  const frames: string[] = [];
  const colors = ['#3498db', '#2ecc71', '#e74c3c', '#f39c12', '#9b59b6'];
  
  for (const color of colors) {
    // Create a canvas with a colored square
    const canvas = createCanvas(400, 400);
    const ctx = canvas.getContext('2d');
    
    // Fill with color
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 400, 400);
    
    // Add ETH Denver text
    ctx.fillStyle = 'white';
    ctx.font = '30px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('ETH Denver', 200, 180);
    ctx.fillText(new Date().toLocaleDateString(), 200, 220);
    
    // Convert to data URL
    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
    frames.push(dataUrl);
  }
  
  return frames;
}

/**
 * Test claiming a POAP with a unique GIF
 */
async function testClaimPOAP(address: string, frames: string[]) {
  console.log(`Claiming POAP for address: ${address}`);
  
  try {
    // Make the claim request
    const response = await axios.post('http://localhost:3000/api/poap/claim', {
      eventId: ETH_DENVER_EVENT_ID,
      address,
      frameData: frames,
      delay: 200,
      width: 400,
      height: 400,
      directClaim: true,
      metadata: {
        address,
        eventName: 'ETH Denver',
        timestamp: new Date().toISOString()
      }
    });
    
    if (response.data.success) {
      console.log(`✅ POAP claimed successfully for ${address}`);
      console.log(`🖼️ GIF URL: ${response.data.data.gifUrl}`);
      console.log(`🔗 Claim URL: ${response.data.data.claimUrl || 'N/A'}`);
      return response.data.data.gifUrl;
    } else {
      console.error(`❌ Failed to claim POAP: ${response.data.message}`);
      return null;
    }
  } catch (error) {
    console.error('Error claiming POAP:', error);
    return null;
  }
}

/**
 * Main test function
 */
async function testEthDenverPOAP() {
  console.log('🚀 Starting ETH Denver POAP test...');
  
  if (ETH_DENVER_EVENT_ID === 'REPLACE_WITH_EVENT_ID_FROM_ANITA') {
    console.error('❌ Please replace the ETH_DENVER_EVENT_ID with the actual event ID from Anita');
    return;
  }
  
  try {
    // 1. Check if the event exists
    console.log(`Checking event ID: ${ETH_DENVER_EVENT_ID}`);
    
    try {
      const event = await poapService.getEvent(ETH_DENVER_EVENT_ID);
      console.log(`✅ Event found: ${event.name}`);
    } catch (error) {
      console.error(`❌ Event not found. Please check the event ID.`);
      return;
    }
    
    // 2. Generate test frames
    const frames = await generateTestFrames();
    console.log(`✅ Generated ${frames.length} test frames`);
    
    // 3. Claim POAPs for test addresses
    const gifUrls: string[] = [];
    
    for (const address of TEST_ADDRESSES) {
      const gifUrl = await testClaimPOAP(address, frames);
      if (gifUrl) {
        gifUrls.push(gifUrl);
      }
    }
    
    // 4. Summary
    console.log('\n📊 Test Summary:');
    console.log(`Total claims attempted: ${TEST_ADDRESSES.length}`);
    console.log(`Successful claims: ${gifUrls.length}`);
    
    console.log('\n🎉 Test completed!');
    console.log('Next steps:');
    console.log('1. Replace test addresses with real participant addresses');
    console.log('2. Integrate the POAPMinting component in your application');
    console.log('3. Start minting unique GIF POAPs for ETH Denver!');
    
  } catch (error) {
    console.error('Error during test:', error);
  }
}

// Run the test
testEthDenverPOAP().catch(console.error); 