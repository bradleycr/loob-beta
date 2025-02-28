# POAP Minting Component Guide

This guide explains how to use the reusable `POAPMinting` component to integrate POAP (Proof of Attendance Protocol) minting with unique animated GIFs into your application.

## Overview

The `POAPMinting` component provides a complete interface for:

1. Selecting from available POAP drops
2. Capturing frames from a webcam to create unique animated GIFs
3. Generating QR codes for claiming POAPs
4. Directly claiming POAPs with the generated GIFs
5. Viewing and downloading minted POAPs

## Prerequisites

Before using the component, ensure you have:

1. A POAP API key set in your `.env.local` file
2. At least one POAP drop set up using the setup script
3. The necessary dependencies installed:
   - `react-qr-code`
   - `react-icons`
   - `axios`

## Setting Up a POAP Drop

To set up a new POAP drop:

1. Run the setup script:
   ```bash
   npm run setup:poap
   ```

2. Follow the prompts to enter:
   - Drop name
   - POAP event ID
   - Optional test Ethereum addresses

This will create:
- A test script for your drop
- A configuration file in the `config` directory
- An npm script to run the test

## Basic Usage

Import and use the `POAPMinting` component in your React application:

```tsx
import { POAPMinting } from '@/components/POAPMinting';

export default function YourPage() {
  const [showPOAPMinting, setShowPOAPMinting] = useState(false);

  return (
    <div>
      <button onClick={() => setShowPOAPMinting(true)}>
        Mint POAP
      </button>

      {showPOAPMinting && (
        <POAPMinting onClose={() => setShowPOAPMinting(false)} />
      )}
    </div>
  );
}
```

## Component Props

The `POAPMinting` component accepts the following props:

| Prop | Type | Description | Required |
|------|------|-------------|----------|
| `onClose` | `() => void` | Function to call when the component is closed | Yes |
| `dropId` | `string` | Specific POAP drop ID to use | No |
| `dropName` | `string` | Name of the POAP drop | No |
| `customFrameCount` | `number` | Number of frames to capture for the GIF | No |
| `customFrameDelay` | `number` | Delay between frames in milliseconds | No |
| `customWidth` | `number` | Width of the GIF in pixels | No |
| `customHeight` | `number` | Height of the GIF in pixels | No |

## Using with a Specific Drop

To use the component with a specific drop:

```tsx
<POAPMinting 
  dropId="186179" 
  dropName="ETH Denver 2023" 
  onClose={() => setShowPOAPMinting(false)} 
/>
```

## Customizing GIF Generation

You can customize the GIF generation parameters:

```tsx
<POAPMinting 
  dropId="186179"
  customFrameCount={10}
  customFrameDelay={150}
  customWidth={500}
  customHeight={500}
  onClose={() => setShowPOAPMinting(false)} 
/>
```

## Component Flow

1. **Select a Drop**: If no `dropId` is provided, users can select from available drops
2. **Start Camera**: Connect to the webcam to capture frames
3. **Load POAP Event**: Load the event details and mint links
4. **Capture & Mint**: Capture frames and generate a unique GIF
5. **Generate QR Code**: Generate a QR code for claiming the POAP
6. **Claim POAP**: Claim the POAP directly or via QR code
7. **View Minted POAPs**: View and download minted POAPs

## Styling

The component uses CSS modules for styling. You can customize the appearance by modifying the `POAPMinting.css` file.

## API Endpoints

The component interacts with the following API endpoints:

- `GET /api/poap/drops` - Get available POAP drops
- `GET /api/poap/event/[id]` - Get details for a specific POAP event
- `POST /api/poap/mint-links` - Request mint links for an event
- `POST /api/poap/gif` - Generate a unique GIF from captured frames
- `POST /api/poap/claim` - Claim a POAP with a generated GIF

## Troubleshooting

If you encounter issues:

1. **Camera not working**: Ensure your browser has permission to access the camera
2. **POAP event not loading**: Verify the drop ID is correct
3. **Mint links not available**: Request new mint links from the POAP dashboard
4. **GIF generation fails**: Check browser console for errors

## Example Integration

Here's a complete example of integrating the component with a modal:

```tsx
import { useState } from 'react';
import { POAPMinting } from '@/components/POAPMinting';

export function POAPButton() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button 
        className="poap-button"
        onClick={() => setIsOpen(true)}
      >
        Mint Your POAP
      </button>

      {isOpen && (
        <div className="modal-overlay">
          <POAPMinting 
            dropId="186179"
            dropName="ETH Denver 2023"
            onClose={() => setIsOpen(false)} 
          />
        </div>
      )}

      <style jsx>{`
        .poap-button {
          background-color: #007bff;
          color: white;
          border: none;
          border-radius: 6px;
          padding: 10px 15px;
          font-size: 1rem;
          cursor: pointer;
        }

        .modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background-color: rgba(0, 0, 0, 0.5);
          display: flex;
          justify-content: center;
          align-items: center;
          z-index: 1000;
        }
      `}</style>
    </>
  );
}
```

## Next Steps

1. Test your integration with the provided test script
2. Customize the component to match your application's design
3. Deploy your application and start minting POAPs! 