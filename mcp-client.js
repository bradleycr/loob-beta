const { createServer } = require('@playwright/mcp');

async function startMCPClient() {
  try {
    const server = createServer({
      launchOptions: { 
        headless: false,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      }
    });

    // Create a simple transport that logs messages
    const transport = {
      onMessage: (callback) => {
        console.log('Received message');
        callback();
      },
      send: (message) => {
        console.log('Sending message:', message);
      }
    };

    // Connect to the transport
    await server.connect(transport);

    // Test the connection with a simple navigation
    await server.execute({
      name: 'browser_navigate',
      parameters: {
        url: 'https://example.com'
      }
    });

    console.log('MCP client started successfully!');
    console.log('You can now use the MCP server with Cursor.');

  } catch (error) {
    console.error('Failed to start MCP client:', error);
    process.exit(1);
  }
}

startMCPClient(); 