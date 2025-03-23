/**
 * Test script for DeepSeek stream parser handling of <think> tags
 * 
 * This script simulates the behavior of the stream parser when handling
 * token streams that contain <think> tags from the DeepSeek model.
 */

// Mock implementation of the stream parser
function mockTogetherStreamParser() {
  let buffer = '';
  let insideThinkTag = false;
  let thinkContent = '';
  let searchForPartialTag = false;
  
  return {
    process: function(chunk) {
      const output = [];
      buffer += chunk;
      
      // Check for partial <think> tags at the end of the previous buffer
      if (searchForPartialTag) {
        searchForPartialTag = false;
        
        // Complete the partial tag if it's there
        if (buffer.startsWith('ink>') || buffer.startsWith('hink>') || buffer.startsWith('ink>')) {
          console.log('Detected partial opening <think> tag completion');
          // We found the completion of a split <think> tag
          insideThinkTag = true;
          buffer = buffer.substring(buffer.indexOf('>') + 1);
          return ''; // Nothing to output yet
        }
        
        // Check for partial closing tags
        if (buffer.startsWith('/think>') || buffer.startsWith('think>')) {
          console.log('Detected partial closing </think> tag completion');
          // We found the completion of a split </think> tag
          
          // Format the thinking content and yield it
          const formattedThinking = `
<div class="react-collapsible-wrapper">
  <div class="react-collapsible-trigger">View reasoning process</div>
  <div class="react-collapsible-content">
${thinkContent.trim()}
  </div>
</div>
          `.trim();
          
          // Reset thinking tracking
          insideThinkTag = false;
          thinkContent = '';
          
          // Process the rest of the buffer after the closing tag
          buffer = buffer.substring(buffer.indexOf('>') + 1);
          return formattedThinking + (buffer.length > 0 ? buffer : '');
        }
      }
      
      // Process <think> tags
      const startTagPos = buffer.indexOf('<think>');
      const endTagPos = buffer.indexOf('</think>');
      
      // Check for partial tag at the end of the buffer
      if (!insideThinkTag && 
          (buffer.endsWith('<') || buffer.endsWith('<t') || 
           buffer.endsWith('<th') || buffer.endsWith('<thi') || 
           buffer.endsWith('<thin') || buffer.endsWith('<think'))) {
        console.log('Detected partial opening <think> tag at end of buffer');
        searchForPartialTag = true;
        const contentBeforeTag = buffer.substring(0, buffer.lastIndexOf('<'));
        buffer = buffer.substring(buffer.lastIndexOf('<'));
        return contentBeforeTag;
      }
      
      // Check for partial closing tag
      if (insideThinkTag && 
          (buffer.endsWith('<') || buffer.endsWith('</') || 
           buffer.endsWith('</t') || buffer.endsWith('</th') || 
           buffer.endsWith('</thi') || buffer.endsWith('</thin') || 
           buffer.endsWith('</think'))) {
        console.log('Detected partial closing </think> tag at end of buffer');
        searchForPartialTag = true;
        thinkContent += buffer.substring(0, buffer.lastIndexOf('<'));
        buffer = buffer.substring(buffer.lastIndexOf('<'));
        return '';
      }
      
      if (!insideThinkTag && startTagPos !== -1) {
        // We've found a starting <think> tag
        // Output everything before the tag
        if (startTagPos > 0) {
          output.push(buffer.substring(0, startTagPos));
        }
        
        insideThinkTag = true;
        buffer = buffer.substring(startTagPos + 7); // +7 to remove <think>
        console.log('Started thinking section');
      } 
      else if (insideThinkTag && endTagPos !== -1) {
        // We've found an ending </think> tag
        // Accumulate thinking content
        thinkContent += buffer.substring(0, endTagPos);
        
        // Format the thinking content
        const formattedThinking = `
<div class="react-collapsible-wrapper">
  <div class="react-collapsible-trigger">View reasoning process</div>
  <div class="react-collapsible-content">
${thinkContent.trim()}
  </div>
</div>
`;
        output.push(formattedThinking);
        
        // Reset thinking tracking
        insideThinkTag = false;
        thinkContent = '';
        buffer = buffer.substring(endTagPos + 8); // +8 to remove </think>
        console.log('Ended thinking section');
        
        // Process any remaining content after the </think> tag
        if (buffer.length > 0) {
          output.push(buffer);
          buffer = '';
        }
      }
      else if (insideThinkTag) {
        // Still inside thinking, accumulate content
        thinkContent += buffer;
        buffer = '';
        console.log('Accumulating thinking content');
      }
      else {
        // Normal text processing - no think tags involved
        output.push(buffer);
        buffer = '';
      }
      
      return output.join('');
    },
    
    // Final call to process any remaining buffer
    flush: function() {
      if (insideThinkTag) {
        // If we're still inside a thinking section, format and return it
        const formattedThinking = `
<div class="react-collapsible-wrapper">
  <div class="react-collapsible-trigger">View reasoning process</div>
  <div class="react-collapsible-content">
${thinkContent}${buffer}
  </div>
</div>
`;
        console.log('Flushing incomplete thinking section');
        return formattedThinking;
      }
      
      return buffer;
    }
  };
}

// Test cases
const testCases = [
  {
    name: "Basic thinking tag",
    chunks: [
      "Let me analyze this problem.\n\n",
      "<think>\n",
      "First, I need to consider the key factors:\n",
      "1. The complexity of the algorithm\n",
      "2. The input size\n",
      "3. The available resources\n",
      "</think>\n\n",
      "Based on my analysis, the optimal solution is O(n log n)."
    ]
  },
  {
    name: "Multiple thinking tags",
    chunks: [
      "This problem has multiple parts.\n\n",
      "<think>\n",
      "For the first part, I need to calculate X.\n",
      "</think>\n\n",
      "Intermediate result: X = 10\n\n",
      "<think>\n",
      "For the second part, I need to use X to derive Y.\n",
      "Y = X * 2\n",
      "</think>\n\n",
      "The final answer is Y = 20."
    ]
  },
  {
    name: "Incomplete thinking tag",
    chunks: [
      "Let me work through this step by step.\n\n",
      "<think>\n",
      "I'll analyze this carefully.\n",
      "Step 1: Understand the problem.\n",
      "Step 2: Break it down into components.\n"
      // Missing closing tag - should be handled properly in flush
    ]
  },
  {
    name: "Thinking tag opening spanning multiple chunks",
    chunks: [
      "Here's my approach:\n\n<th",
      "ink>\nLet me think about this carefully.\n",
      "I need to consider all angles.\n</think>\n\n",
      "After careful consideration, I recommend option B."
    ]
  },
  {
    name: "Thinking tag closing spanning multiple chunks",
    chunks: [
      "Here's another approach:\n\n<think>\n",
      "Let me analyze this systematically.\n",
      "Step 1: Define the problem\n",
      "Step 2: Explore solutions\n</th",
      "ink>\n\nBased on my analysis, option C is optimal."
    ]
  }
];

// Run tests
console.log("=== DEEPSEEK STREAM PARSER TESTS ===\n");

testCases.forEach((testCase, index) => {
  console.log(`\n----- Test Case ${index + 1}: ${testCase.name} -----`);
  
  const parser = mockTogetherStreamParser();
  let result = '';
  
  // Process each chunk
  testCase.chunks.forEach((chunk, chunkIndex) => {
    console.log(`\nProcessing chunk ${chunkIndex + 1}:`, JSON.stringify(chunk));
    const output = parser.process(chunk);
    if (output) {
      result += output;
      console.log("Current output:", JSON.stringify(output));
    } else {
      console.log("Current output: (no output)");
    }
  });
  
  // Flush any remaining content
  const finalOutput = parser.flush();
  if (finalOutput) {
    result += finalOutput;
    console.log("\nFinal flush output:", JSON.stringify(finalOutput));
  }
  
  console.log("\nFinal result:");
  console.log("=".repeat(50));
  console.log(result);
  console.log("=".repeat(50));
});

console.log("\n\n=== TESTS COMPLETED ==="); 