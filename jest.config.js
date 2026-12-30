// Jest expects NODE_ENV=test so React loads its development build. Some CI
// providers (Vercel among them) export NODE_ENV=production for the build
// step, which breaks React.act in component tests, so force it here.
process.env.NODE_ENV = 'test';

const nextJest = require('next/jest');

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files in your test environment
  dir: './',
});

// Add any custom config to be passed to Jest
const customJestConfig = {
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testEnvironment: 'jest-environment-jsdom',
  // Several dependencies ship ESM-only builds; transform them instead of ignoring.
  transformIgnorePatterns: [
    '/node_modules/(?!(lucide-react|react-markdown|remark-gfm|devlop|hast-util-.*|html-url-attributes|remark-parse|remark-rehype|unified|unist-util-.*|vfile.*|mdast-util-.*|micromark.*|decode-named-character-reference|character-entities.*|estree-util-.*|style-to-js|style-to-object|inline-style-parser|property-information|space-separated-tokens|comma-separated-tokens|ccount|escape-string-regexp|longest-streak|markdown-table|parse-entities|stringify-entities|trim-lines|trough|bail|extend|is-plain-obj|zwitch|three|@mediapipe|@tensorflow|react-force-graph-.*|@react-spring|@use-gesture|maplibre-gl|nanoid)/)',
  ],
  moduleNameMapper: {
    // Handle module aliases (mirrors tsconfig paths: "@/*" -> "./*")
    '^@/components/(.*)$': '<rootDir>/components/$1',
    '^@/pages/(.*)$': '<rootDir>/pages/$1',
    '^@/(.*)$': '<rootDir>/$1',
    // Static assets / styles used by components under test
    '\\.(css|less|scss|sass)$': 'identity-obj-proxy',
  },
  testMatch: [
    "**/__tests__/**/*.test.[jt]s?(x)"
  ],
  testPathIgnorePatterns: ['/node_modules/', '/.next/', '/archive/'],
  // Coverage is opt-in (`npm run test:coverage`); a default `npm test` should
  // not fail because the repo is far below an arbitrary global threshold.
  collectCoverage: false,
  collectCoverageFrom: [
    'components/**/*.{js,jsx,ts,tsx}',
    'app/**/*.{js,jsx,ts,tsx}',
    'lib/**/*.{js,jsx,ts,tsx}',
    '!**/*.d.ts',
    '!**/node_modules/**',
  ],
};

// next/jest appends custom transformIgnorePatterns to its default '/node_modules/'
// regex, so a custom pattern can never un-ignore ESM packages. Wrap the config
// factory and replace the list after next/jest has built it.
module.exports = async () => {
  const config = await createJestConfig(customJestConfig)();
  config.transformIgnorePatterns = [
    '/node_modules/(?!(lucide-react|react-markdown|remark-gfm|devlop|hast-util-.*|html-url-attributes|remark-parse|remark-rehype|unified|unist-util-.*|vfile.*|mdast-util-.*|micromark.*|decode-named-character-reference|character-entities.*|estree-util-.*|style-to-js|style-to-object|inline-style-parser|property-information|space-separated-tokens|comma-separated-tokens|ccount|escape-string-regexp|longest-streak|markdown-table|parse-entities|stringify-entities|trim-lines|trough|bail|extend|is-plain-obj|zwitch|three|@mediapipe|@tensorflow|react-force-graph-.*|@react-spring|@use-gesture|maplibre-gl|nanoid)/)',
    '^.+\\.module\\.(css|sass|scss)$',
  ];
  return config;
};