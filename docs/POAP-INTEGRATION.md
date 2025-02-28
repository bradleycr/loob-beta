# POAP Integration Guide

This document provides comprehensive information about the POAP (Proof of Attendance Protocol) integration in the Loob application.

## Table of Contents

- [Overview](#overview)
- [Setup](#setup)
- [Architecture](#architecture)
- [Usage Guide](#usage-guide)
- [Testing](#testing)
- [Troubleshooting](#troubleshooting)
- [Production Deployment](#production-deployment)
- [Monitoring](#monitoring)
- [FAQ](#faq)

## Overview

The POAP integration allows users to create and distribute Proof of Attendance Protocol tokens for events. POAPs are NFTs that serve as digital mementos, proving that the holder attended a specific event. Our integration provides a seamless experience for:

1. Creating POAP events
2. Generating mint links
3. Creating animated GIFs from webcam captures
4. Generating QR codes for claiming POAPs
5. Direct claiming with Ethereum addresses
6. Tracking claims and usage

## Setup

### Prerequisites

- POAP API key (obtain from [POAP API Documentation](https://documentation.poap.tech/))
- Supabase account and project
- Node.js 16+ and npm/yarn

### Environment Variables

Add the following environment variables to your `.env.local` file:

```
# POAP API Configuration
POAP_API_URL=https://api.poap.tech
POAP_API_KEY=your_poap_api_key_here

# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url_here
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key_here
```

### Database Setup

Run the Supabase migration to create the necessary tables:

```bash
npx supabase migration up
```

This will create the following tables:
- `poap_events`: Stores information about POAP events
- `poap_mint_links`: Stores mint links for events
- `poap_claims`: Stores claim information

It will also create a storage bucket for POAP GIFs with appropriate access policies.

## Architecture

The POAP integration consists of the following components:

### Backend

1. **API Routes**:
   - `/api/poap/event`: Creates and retrieves POAP events
   - `/api/poap/claim`: Handles POAP claiming
   - `/api/poap/gif`: Generates GIFs from webcam frames

2. **Services**:
   - `poapService.ts`: Handles communication with the POAP API
   - `supabase.ts`: Handles database operations

### Frontend

1. **Components**:
   - `POAPMinting.tsx`: Main component for POAP minting
   - Supporting UI components for webcam capture, QR code display, etc.

### Database

1. **Tables**:
   - `poap_events`: Stores event information
   - `poap_mint_links`: Stores mint links
   - `poap_claims`: Stores claim information

2. **Storage**:
   - `poap-gifs`: Bucket for storing generated GIFs

## Usage Guide

### Creating a POAP Event

1. Navigate to the POAP creation interface
2. Fill in the event details:
   - Name
   - Description
   - Start and end dates
   - Email for notifications
   - Number of requested codes
3. Upload an image for the event (optional)
4. Submit the form to create the event

### Minting POAPs

1. Navigate to the POAP minting interface
2. Select the event for which you want to mint POAPs
3. Capture frames using the webcam
4. Choose a claiming method:
   - QR Code: Generates a QR code that can be scanned to claim the POAP
   - Direct Claim: Enter an Ethereum address to claim the POAP directly
5. For QR Code claiming:
   - Share the generated QR code with the recipient
   - The recipient scans the QR code and enters their Ethereum address
   - The POAP is claimed to their address
6. For Direct Claim:
   - Enter the recipient's Ethereum address
   - The POAP is claimed directly to their address

## Testing

### Automated Tests

Run the following commands to test the POAP integration:

```bash
# Run unit tests
npm test -- app/api/__tests__/poap.test.ts

# Run integration tests
npm test -- app/api/__tests__/poap-integration.test.ts

# Run end-to-end test
npm run test:poap

# Create a test image for POAP testing
npm run create-test-image

# Run production readiness check
npm run poap:check
```

### Manual Testing

Follow the [POAP Testing Checklist](./poap-testing-checklist.md) for comprehensive manual testing.

## Troubleshooting

### Common Issues

1. **API Key Issues**
   - Verify the API key is valid
   - Verify the API key has the necessary permissions
   - Check for API rate limiting

2. **GIF Generation Issues**
   - Verify the canvas library is properly installed
   - Verify the GIF encoder is properly installed
   - Check for memory issues during GIF generation

3. **Supabase Issues**
   - Verify the Supabase credentials are valid
   - Verify the Supabase tables exist with the proper schema
   - Check for Supabase rate limiting or quota issues

4. **POAP API Issues**
   - Check the POAP API status
   - Verify the event exists in the POAP system
   - Verify the mint links are valid
   - Check for POAP API rate limiting

### Debugging Steps

1. Check the server logs for error messages
2. Verify the environment variables are set correctly
3. Test the API endpoints directly using tools like Postman
4. Check the Supabase dashboard for database errors
5. Verify the POAP API is accessible
6. Check the network requests in the browser developer tools

## Production Deployment

### Deployment Checklist

1. Set up environment variables in your production environment
2. Run the production readiness check: `npm run poap:check`
3. Deploy the application to your production environment
4. Verify the POAP integration works in production
5. Set up monitoring and alerts

### Security Considerations

1. Protect your POAP API key
2. Implement rate limiting for API endpoints
3. Validate all user inputs
4. Implement proper error handling
5. Use HTTPS for all communications
6. Implement authentication for sensitive operations

## Monitoring

### Metrics to Monitor

1. POAP event creation rate
2. POAP claim rate
3. API response times
4. Error rates
5. Storage usage

### Alerts

Set up alerts for:

1. API failures
2. High error rates
3. Slow response times
4. Storage quota issues

## FAQ

### Q: How many POAPs can I create?
A: The number of POAPs you can create depends on your POAP API quota. Check with the POAP team for your specific limits.

### Q: How long does it take to create a POAP event?
A: POAP event creation typically takes a few seconds, but it may take longer during high traffic periods.

### Q: Can I customize the POAP image?
A: Yes, you can upload a custom image for your POAP event.

### Q: How do users claim POAPs?
A: Users can claim POAPs by scanning a QR code or by direct claiming with their Ethereum address.

### Q: Can I track who has claimed POAPs?
A: Yes, you can track claims in the Supabase database.

### Q: What happens if a user tries to claim a POAP twice?
A: The system prevents duplicate claims. Each mint link can only be used once.

### Q: Can I delete a POAP event?
A: Once created, POAP events cannot be deleted, but they can be modified through the POAP admin interface.

### Q: How can I get support for POAP integration issues?
A: Contact the POAP team at [https://documentation.poap.tech/reference/support](https://documentation.poap.tech/reference/support) or your internal support team. 