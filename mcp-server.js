const { spawn } = require('child_process');

function startMCPServer() {
  console.log('Starting Playwright MCP server...');
  
  const mcp = spawn('npx', ['@playwright/mcp@latest'], {
    stdio: 'inherit',
    shell: true
  });

  mcp.on('error', (error) => {
    console.error('Failed to start MCP server:', error);
    process.exit(1);
  });

  mcp.on('close', (code) => {
    console.log(`MCP server exited with code ${code}`);
  });
}

startMCPServer(); 