import { createServer } from '@playwright/mcp';

async function testMCP() {
  try {
    const server = createServer({
      launchOptions: { headless: false }
    });

    // Create a simple transport for testing
    const transport = {
      onMessage: (callback: (message: any) => void) => {
        // Handle incoming messages
      },
      send: (message: any) => {
        console.log('Sending message:', message);
      }
    };

    await server.connect(transport);

    // Test navigation
    await server.execute({
      name: 'browser_navigate',
      parameters: {
        url: 'https://example.com'
      }
    });

    console.log('MCP test successful!');
  } catch (error) {
    console.error('MCP test failed:', error);
  }
}

testMCP(); 