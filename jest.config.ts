import type { Config } from 'jest';
import nextJest from 'next/jest';

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files in your test environment
  dir: './',
});

// Add any custom config to be passed to Jest
const customJestConfig = {
  setupFilesAfterEnv: ['<rootDir>/test/setup.tsx'],
  testEnvironment: 'jest-environment-jsdom',
  moduleNameMapper: {
    // Handle module aliases
    '^@/components/(.*)$': '<rootDir>/components/$1',
    '^@/lib/(.*)$': '<rootDir>/lib/$1',
    '^@babylonjs/core$': '<rootDir>/test/mocks/babylonjs.ts',
  },
  transformIgnorePatterns: [
    '/node_modules/(?!(@babylonjs/core)/)',
  ],
  collectCoverage: true,
  collectCoverageFrom: [
    'components/**/*.{js,jsx,ts,tsx}',
    'lib/**/*.{js,jsx,ts,tsx}',
    '!**/*.d.ts',
    '!**/node_modules/**',
  ],
  testMatch: [
    '<rootDir>/**/*.test.{js,jsx,ts,tsx}'
  ],
  // Add timeout to prevent tests from running indefinitely
  testTimeout: 30000,
  // Force exit after tests complete
  forceExit: true,
  // Detect open handles (like unresolved promises or timers)
  detectOpenHandles: true,
  // Set a reasonable test environment timeout
  testEnvironmentOptions: {
    url: 'http://localhost/'
  },
};

// createJestConfig is exported this way to ensure that next/jest can load the Next.js config which is async
export default createJestConfig(customJestConfig); 