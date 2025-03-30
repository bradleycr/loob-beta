import { createServer } from '@playwright/mcp';
import express from 'express';
import { Server } from 'http';
import { WebSocketServer } from 'ws';

const app = express();
const server = new Server(app);
const wss = new WebSocketServer({ server });

const PORT = process.env.PORT || 3001;

async function startMCPServer() {
  try {
    const mcpServer = createServer({
      launchOptions: { 
        headless: false,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      }
    });

    // Handle WebSocket connections
    wss.on('connection', async (ws) => {
      console.log('New WebSocket connection established');

      // Create transport for this connection
      const transport = {
        onMessage: (callback: (message: any) => void) => {
          ws.on('message', (data) => {
            try {
              const message = JSON.parse(data.toString());
              
              // Handle heartbeat messages directly
              if (message.type === 'heartbeat') {
                // Respond to heartbeat with an acknowledgment
                ws.send(JSON.stringify({ type: 'heartbeat_ack', timestamp: Date.now() }));
                return;
              }
              
              // Pass other messages to the callback
              callback(message);
            } catch (error) {
              console.error('Error parsing message:', error);
            }
          });
        },
        send: (message: any) => {
          ws.send(JSON.stringify(message));
        }
      };

      // Connect MCP server to this transport
      await mcpServer.connect(transport);

      // Handle client disconnection
      ws.on('close', () => {
        console.log('Client disconnected');
      });
    });

    // Start the server
    server.listen(PORT, () => {
      console.log(`MCP Server running on port ${PORT}`);
      console.log(`WebSocket endpoint: ws://localhost:${PORT}`);
    });

  } catch (error) {
    console.error('Failed to start MCP server:', error);
    process.exit(1);
  }
}

startMCPServer(); 