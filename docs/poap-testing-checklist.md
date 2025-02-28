# POAP Testing Checklist

Use this checklist to verify that all aspects of the POAP integration are working correctly.

## Environment Setup

- [ ] Environment variables are properly configured
  - [ ] `POAP_API_KEY` is set
  - [ ] `POAP_API_URL` is set
  - [ ] `NEXT_PUBLIC_SUPABASE_URL` is set
  - [ ] `NEXT_PUBLIC_SUPABASE_ANON_KEY` is set
  - [ ] `SUPABASE_SERVICE_ROLE_KEY` is set

- [ ] Supabase tables are created
  - [ ] `poap_events` table exists
  - [ ] `poap_mint_links` table exists
  - [ ] `poap_claims` table exists

- [ ] Supabase storage is configured
  - [ ] `poap-gifs` bucket exists
  - [ ] Appropriate access policies are set

## API Endpoints

### Event Creation

- [ ] `/api/poap/event` endpoint is accessible
- [ ] Can create a new POAP event with valid parameters
- [ ] Receives appropriate error when creating an event with invalid parameters
- [ ] Event data is stored in Supabase
- [ ] Can retrieve event details for an existing event

### Mint Links

- [ ] Can request mint links for an existing event
- [ ] Mint links are stored in Supabase
- [ ] Can retrieve mint links for an existing event

### GIF Generation

- [ ] `/api/poap/gif` endpoint is accessible
- [ ] Can generate a GIF from webcam frames
- [ ] GIF is stored in Supabase storage
- [ ] Can retrieve a generated GIF
- [ ] GIF generation handles errors gracefully

### Claiming

- [ ] `/api/poap/claim` endpoint is accessible
- [ ] Can claim a POAP with a valid mint link and Ethereum address
- [ ] Receives appropriate error when claiming with an invalid mint link
- [ ] Receives appropriate error when claiming with an invalid Ethereum address
- [ ] Claim data is stored in Supabase
- [ ] Cannot claim the same mint link twice
- [ ] Direct claiming works correctly
- [ ] QR code claiming works correctly

## UI Components

### POAPMinting Component

- [ ] Component renders correctly
- [ ] Webcam capture works
- [ ] Frame capture works
- [ ] GIF preview displays correctly
- [ ] QR code generation works
- [ ] QR code displays correctly
- [ ] Direct claiming option works
- [ ] Ethereum address validation works
- [ ] Error messages display correctly
- [ ] Success messages display correctly
- [ ] Loading states display correctly

### Event Creation Form

- [ ] Form renders correctly
- [ ] All required fields are present
- [ ] Validation works correctly
- [ ] Form submission works
- [ ] Error handling works
- [ ] Success message displays correctly

## End-to-End Flows

### Event Creation Flow

- [ ] Can navigate to event creation form
- [ ] Can fill out all required fields
- [ ] Can submit the form
- [ ] Event is created in the POAP system
- [ ] Event data is stored in Supabase
- [ ] Redirects to appropriate page after creation

### Minting Flow with QR Code

- [ ] Can navigate to minting interface
- [ ] Can select an existing event
- [ ] Can capture frames with webcam
- [ ] Can generate a GIF
- [ ] Can generate a QR code
- [ ] QR code can be scanned
- [ ] POAP can be claimed via QR code

### Minting Flow with Direct Claiming

- [ ] Can navigate to minting interface
- [ ] Can select an existing event
- [ ] Can capture frames with webcam
- [ ] Can generate a GIF
- [ ] Can enter a valid Ethereum address
- [ ] Can claim directly to the Ethereum address
- [ ] Claim is recorded in Supabase

## Error Handling

- [ ] Handles network errors gracefully
- [ ] Displays appropriate error messages
- [ ] Recovers from errors without crashing
- [ ] Logs errors appropriately

## Performance

- [ ] GIF generation completes in a reasonable time
- [ ] API endpoints respond in a reasonable time
- [ ] UI remains responsive during operations
- [ ] Memory usage remains reasonable

## Security

- [ ] API endpoints validate input
- [ ] API endpoints authenticate requests where appropriate
- [ ] Sensitive data is not exposed in client-side code
- [ ] Rate limiting is in place
- [ ] CORS is properly configured

## Accessibility

- [ ] UI components are keyboard accessible
- [ ] UI components have appropriate ARIA attributes
- [ ] Color contrast meets WCAG standards
- [ ] Error messages are screen reader friendly
- [ ] Loading states are announced to screen readers

## Browser Compatibility

- [ ] Works in Chrome
- [ ] Works in Firefox
- [ ] Works in Safari
- [ ] Works in Edge
- [ ] Works on mobile browsers

## Responsiveness

- [ ] UI adapts to different screen sizes
- [ ] UI is usable on mobile devices
- [ ] UI is usable on tablets
- [ ] UI is usable on desktop

## Internationalization

- [ ] UI text can be translated
- [ ] Dates and times are formatted correctly for different locales
- [ ] Right-to-left languages are supported

## Documentation

- [ ] API endpoints are documented
- [ ] UI components are documented
- [ ] Setup instructions are documented
- [ ] Troubleshooting steps are documented
- [ ] FAQ is up to date

## Monitoring

- [ ] Error logging is in place
- [ ] Performance metrics are tracked
- [ ] Usage metrics are tracked
- [ ] Alerts are configured for critical issues

## Notes

Use this section to record any issues, observations, or follow-up items discovered during testing.

| Issue | Description | Status | Assigned To |
|-------|-------------|--------|-------------|
|       |             |        |             | 