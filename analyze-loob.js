const { spawn } = require('child_process');
const http = require('http');

async function analyzeLoobClub() {
  try {
    // Start the MCP server
    const mcp = spawn('npx', ['@playwright/mcp@latest'], {
      stdio: 'inherit',
      shell: true
    });

    // Wait for the server to start
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Make a request to the MCP server
    const options = {
      hostname: 'localhost',
      port: 3001,
      path: '/',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      console.log(`Status Code: ${res.statusCode}`);
      res.on('data', (chunk) => {
        console.log('Response:', chunk.toString());
      });
    });

    req.on('error', (error) => {
      console.error('Error:', error);
    });

    // Send the navigation command
    req.write(JSON.stringify({
      command: 'browser_navigate',
      parameters: {
        url: 'https://loob.club'
      }
    }));

    req.end();

  } catch (error) {
    console.error('Error during analysis:', error);
  }
}

analyzeLoobClub(); 