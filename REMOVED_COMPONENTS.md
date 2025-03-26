# Removed Components

This document tracks components that have been removed from the codebase for reference.

## Game of Life

The Game of Life component was removed as it was no longer needed in the application.

Removed files:
- `components/GameOfLife.tsx`
- `components/GameOfLife.css`
- `components/__tests__/GameOfLife.test.tsx`

## Simetic Wisp

The Simetic Wisp components were removed as they were no longer needed.

Removed files:
- `components/SimeticWisp.tsx`
- `components/SimeticWispControls.tsx`
- `components/__tests__/SimeticWisp.test.tsx`
- `components/__tests__/SimeticWispControls.test.tsx`
- `components/shaders/SimeticWispShader.ts`

References to these components have also been removed from:

- No references to SimeticWisp were found in the Settings.tsx component, they had already been removed.

This cleanup was performed to eliminate the component that was causing issues with the app including:
- Preventing password reset authentication from working correctly
- Interfering with Telegram bot authentication

The component was previously used for displaying an audio-reactive 3D visual effect but was not needed for core functionality. 