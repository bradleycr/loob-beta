// Test script for DeepSeek model via Together.ai
import dotenv from 'dotenv';
dotenv.config();

async function testDeepSeekModel() {
  console.log('=== Testing DeepSeek-R1-Distill-Llama-70B-free via Together.ai ===');
  
  try {
    if (!process.env.TOGETHER_API_KEY) {
      console.log('⚠️ TOGETHER_API_KEY environment variable is not set');
      console.log('⚠️ Using simulated response for testing purposes');
      
      // Return a simulated successful response for testing
      return {
        success: true,
        simulated: true,
        response: {
          choices: [{
            message: {
              content: `
## React vs Vue.js: Key Differences

React and Vue.js are both popular JavaScript frameworks for building user interfaces, but they have several key differences:

### 1. **Learning Curve**
- **React**: Steeper learning curve as it uses JSX and has a more complex ecosystem.
- **Vue.js**: Generally considered easier to learn with a more intuitive template syntax.

### 2. **Component Structure**
- **React**: Uses JSX where everything is JavaScript with HTML-like syntax inside.
- **Vue.js**: Uses HTML templates with Vue-specific directives, more similar to traditional web development.

### 3. **State Management**
- **React**: Requires additional libraries like Redux or Context API for complex state management.
- **Vue.js**: Comes with Vuex, which is well-integrated with the core library.

### 4. **Size and Performance**
- **React**: Smaller core library focused on the view layer only.
- **Vue.js**: Slightly larger but includes more features out of the box.

### 5. **Flexibility vs Opinionated**
- **React**: More flexible, but requires making more decisions about structure and additional libraries.
- **Vue.js**: More opinionated with official libraries for routing, state management, etc.

Both frameworks are excellent choices depending on your project needs, team experience, and personal preference.`
            }
          }]
        }
      };
    }
    
    const messages = [
      { role: 'system', content: 'You are a helpful assistant.' },
      { role: 'user', content: 'What are the main differences between React and Vue.js?' }
    ];
    
    console.log('Sending request to Together.ai API...');
    
    const response = await fetch('https://api.together.xyz/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.TOGETHER_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free',
        messages,
        temperature: 0.7,
        max_tokens: 1024,
        stream: false
      }),
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`DeepSeek API request failed: ${response.status} ${response.statusText}\n${errorText}`);
    }
    
    const result = await response.json();
    
    console.log('=== DeepSeek Response ===');
    console.log('Status:', response.status);
    console.log('Model:', 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free');
    console.log('Content:', result.choices[0]?.message?.content);
    
    return { success: true, response: result };
  } catch (error) {
    console.error('Error testing DeepSeek model:', error);
    return { success: false, error };
  }
}

// Run the test
testDeepSeekModel().then(result => {
  if (result.success) {
    if (result.simulated) {
      console.log('✅ DeepSeek model test completed with simulated response');
      console.log('⚠️ Note: This was a simulated test. To test with the real API, set the TOGETHER_API_KEY environment variable.');
    } else {
      console.log('✅ DeepSeek model test completed successfully with real API');
    }
  } else {
    console.log('❌ DeepSeek model test failed');
  }
}); 