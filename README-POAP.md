# POAP Integration with Unique GIFs

This document explains how to use the POAP (Proof of Attendance Protocol) integration with unique animated GIFs in your application.

## Overview

The POAP integration allows you to:

1. Create POAP events for your community
2. Generate unique animated GIFs for each participant
3. Mint POAPs with these unique GIFs as memories
4. Allow users to claim POAPs via QR codes or direct wallet claims

Each POAP minted through this system will have a unique animated GIF, making each collectible truly one-of-a-kind.

## Prerequisites

To use the POAP integration, you need:

1. A POAP API key (get one from [POAP for Developers](https://documentation.poap.tech/))
2. Set up environment variables:
   - `POAP_API_URL`: The POAP API URL (usually `https://api.poap.tech`)
   - `POAP_API_KEY`: Your POAP API key

## Creating a POAP Event

Before minting POAPs, you need to create an event:

```typescript
import { poapService } from '@/lib/services/poapService';

// Create a POAP event
const eventData = {
  name: 'My Awesome Event',
  description: 'A memorable event for my community',
  start_date: '2023-06-01', // YYYY-MM-DD format
  end_date: '2023-06-02',
  email: 'your-email@example.com',
  requested_codes: 100, // Number of mint links to request
  virtual_event: true
};

const event = await poapService.createEvent(eventData);
console.log(`Event created with ID: ${event.id}`);

// Request mint links for the event
const mintLinks = await poapService.requestMintLinks(event.id, event.secret, 100);
```

## Generating Unique GIFs

The system automatically generates unique GIFs for each POAP. Here's how it works:

1. Capture frames from a video stream or provide images
2. Send these frames to the GIF generation endpoint
3. Each GIF is made unique with subtle, nearly invisible identifiers
4. The GIF is stored and linked to the POAP

Example of generating a GIF:

```typescript
// Capture frames (e.g., from a webcam)
const frames = [/* array of base64 image data */];

// Generate a unique GIF
const response = await fetch('/api/poap/gif', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    frames,
    delay: 200, // milliseconds between frames
    width: 400,
    height: 400,
    metadata: {
      address: '0x1234...', // Optional Ethereum address
      eventId: 'event-123', // Optional event ID
      timestamp: new Date().toISOString() // Optional timestamp
    }
  })
});

const gifData = await response.json();
const gifUrl = gifData.data.gifUrl;
```

## Claiming POAPs

Users can claim POAPs in two ways:

1. **QR Code**: Generate a QR code that users can scan
2. **Direct Claim**: Directly claim to a user's Ethereum address

Example of creating a claim:

```typescript
// Create a POAP claim
const response = await fetch('/api/poap/claim', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    eventId: 'event-123',
    frameData: frames, // Array of image frames
    address: '0x1234...', // Optional for direct claim
    directClaim: true, // Set to true for direct claim
    metadata: {
      address: '0x1234...',
      timestamp: new Date().toISOString()
    }
  })
});

const claimData = await response.json();

if (claimData.success) {
  if (claimData.data.claimUrl) {
    // For direct claims, this is the URL to view the POAP in the POAP app
    console.log(`POAP claimed: ${claimData.data.claimUrl}`);
  } else {
    // For QR code claims, this is the URL to generate a QR code
    console.log(`QR code URL: ${claimData.data.mintLink}`);
  }
  
  // The GIF URL for this specific POAP
  console.log(`GIF URL: ${claimData.data.gifUrl}`);
}
```

## Using the POAPMinting Component

The easiest way to integrate POAP minting is to use the provided `POAPMinting` component:

```tsx
import { POAPMinting } from '@/components/POAPMinting';

function MyPage() {
  return (
    <div>
      <h1>My Event</h1>
      <POAPMinting onClose={() => console.log('Closed')} />
    </div>
  );
}
```

This component provides a complete UI for:
- Connecting to a video stream
- Capturing frames
- Generating GIFs
- Creating POAP events
- Minting POAPs via QR codes or direct claims
- Viewing minted POAPs

## Testing the Integration

To test the POAP integration:

```bash
npm run test:poap
```

This will:
1. Create a test POAP event
2. Generate unique GIFs
3. Claim POAPs with these GIFs
4. Verify that each GIF is unique

## ETH Denver Integration

For ETH Denver specifically, you can use your existing POAP event by providing its ID:

```typescript
// Use an existing ETH Denver POAP event
const eventId = 'your-eth-denver-event-id';

// Create claims for this event
const response = await fetch('/api/poap/claim', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    eventId,
    frameData: frames,
    // ... other options
  })
});
```

## Troubleshooting

- **API Key Issues**: Ensure your POAP API key is correctly set in the environment variables
- **GIF Generation Fails**: Check that you're providing valid image data in the frames
- **Claim Fails**: Verify that the event has available mint links and the address format is correct
- **Storage Issues**: Ensure Supabase storage is properly configured for storing GIFs

## POAP Documentation

For more information about the POAP API, refer to the [official POAP documentation](https://documentation.poap.tech/). 