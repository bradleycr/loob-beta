import { createServer } from '@playwright/mcp';

async function analyzeLoobClub() {
  try {
    const server = createServer({
      launchOptions: { 
        headless: false,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      }
    });

    // Create transport for logging
    const transport = {
      onMessage: (callback: (message: any) => void) => {
        console.log('Received message:', message);
        callback(message);
      },
      send: (message: any) => {
        console.log('Sending message:', message);
      }
    };

    await server.connect(transport);

    // Navigate to loob.club
    console.log('Navigating to loob.club...');
    await server.execute({
      name: 'browser_navigate',
      parameters: {
        url: 'https://loob.club'
      }
    });

    // Wait for page to load
    await server.execute({
      name: 'browser_wait',
      parameters: {
        time: 5
      }
    });

    // Take a snapshot of the page to analyze its structure
    console.log('Taking page snapshot...');
    const snapshot = await server.execute({
      name: 'browser_snapshot',
      parameters: {}
    });

    console.log('Page snapshot:', snapshot);

    // Look for any error messages or API-related elements
    console.log('Analyzing page for API-related elements...');
    
    // Check for any error messages in the console
    const errors = await server.execute({
      name: 'browser_evaluate',
      parameters: {
        script: `
          const errors = [];
          const consoleMessages = window.console.messages || [];
          consoleMessages.forEach(msg => {
            if (msg.type === 'error' || msg.type === 'warning') {
              errors.push(msg.text);
            }
          });
          return errors;
        `
      }
    });

    console.log('Found errors:', errors);

    // Look for API-related elements
    const apiElements = await server.execute({
      name: 'browser_evaluate',
      parameters: {
        script: `
          const elements = [];
          // Look for elements with API-related classes or IDs
          document.querySelectorAll('[class*="api"], [id*="api"], [class*="ai"], [id*="ai"]').forEach(el => {
            elements.push({
              tag: el.tagName,
              id: el.id,
              class: el.className,
              text: el.textContent
            });
          });
          return elements;
        `
      }
    });

    console.log('API-related elements:', apiElements);

    // Check for any failed network requests
    const networkErrors = await server.execute({
      name: 'browser_evaluate',
      parameters: {
        script: `
          const errors = [];
          const entries = window.performance.getEntriesByType('resource');
          entries.forEach(entry => {
            if (entry.initiatorType === 'fetch' || entry.initiatorType === 'xmlhttprequest') {
              if (entry.duration === 0 || entry.transferSize === 0) {
                errors.push({
                  url: entry.name,
                  type: entry.initiatorType,
                  duration: entry.duration
                });
              }
            }
          });
          return errors;
        `
      }
    });

    console.log('Network errors:', networkErrors);

    console.log('Analysis complete!');

  } catch (error) {
    console.error('Error during analysis:', error);
  }
}

analyzeLoobClub(); 