import dotenv from 'dotenv';

// Load environment variables from .env.local
dotenv.config({ path: '.env.local' });

// Log environment variables (redacted)
console.log('Environment variables loaded:', {
  TOGETHER_API_KEY: process.env.TOGETHER_API_KEY ? '***' + process.env.TOGETHER_API_KEY.slice(-4) : undefined,
});

async function testTogetherAI() {
  console.log('=== Testing Together.ai Chat ===');
  
  try {
    const messages = [{
      role: 'user',
      content: 'Hello, how are you?'
    }];
    
    const response = await fetch('https://api.together.xyz/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.TOGETHER_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'mistralai/Mixtral-8x7B-Instruct-v0.1',
        messages,
        stream: false,
        temperature: 0.7,
        max_tokens: 1024
      }),
    });
    
    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Together.ai request failed: ${response.status} ${response.statusText}\n${error}`);
    }
    
    const result = await response.json();
    console.log('Chat completion successful:', { 
      model: 'Mixtral-8x7B',
      content: result.choices[0]?.message?.content
    });
  } catch (error) {
    console.error('Chat completion test failed:', error);
  }

  console.log('\n=== Testing Together.ai Embeddings ===');
  
  try {
    const response = await fetch('https://api.together.xyz/v1/embeddings', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.TOGETHER_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'togethercomputer/m2-bert-80M-8k-base',
        input: 'Test embedding generation',
      }),
    });
    
    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Together.ai embeddings request failed: ${response.status} ${response.statusText}\n${error}`);
    }
    
    const result = await response.json();
    console.log('Embedding generation successful, vector length:', result.data[0].embedding.length);
  } catch (error) {
    console.error('Embedding test failed:', error);
  }
}

// Run test
testTogetherAI().catch(console.error); 