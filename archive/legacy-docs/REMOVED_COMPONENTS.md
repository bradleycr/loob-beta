# Removed Components

The following components have been removed from the codebase:

## SimeticWisp Component and Related Files

- `components/SimeticWisp.tsx`
- `components/SimeticWispControls.tsx`
- `components/shaders/SimeticWispShader.ts`
- `components/SimeticWisp.test.tsx`
- `components/__tests__/SimeticWisp.test.tsx`
- `components/__tests__/SimeticWispControls.test.tsx`

References to these components have also been removed from:

- No references to SimeticWisp were found in the Settings.tsx component, they had already been removed.

This cleanup was performed to eliminate the component that was causing issues with the app including:
- Preventing password reset authentication from working correctly
- Interfering with Telegram bot authentication

The component was previously used for displaying an audio-reactive 3D visual effect but was not needed for core functionality. 