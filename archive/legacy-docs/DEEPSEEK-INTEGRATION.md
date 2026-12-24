# DeepSeek Model Integration with Loob App

## Overview
This document outlines the integration of the `deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free` model as a fallback option in the Loob application. This free model is accessible through the Together.ai API and provides a robust backup when other models fail.

## Implementation Details

### Added as a Selectable Model
The DeepSeek Llama 70B model has been added to the settings UI as a directly selectable model:

```typescript
{ id: 'deepseek-llama-70b', label: "DeepSeek Llama 70B", value: "deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free" }
```

Users can now explicitly choose this model from the Settings panel.

### Added as a Fallback Model
The model has been implemented as a fallback option in the following scenarios:

1. When a Together.ai model request fails, the system will try DeepSeek before falling back to OpenAI.
2. When all OpenAI models fail, the system will try DeepSeek as the final fallback option.
3. If DeepSeek fails as the final fallback, the system will make one last attempt with Mixtral-8x7B.

### Testing Tools
Two testing tools have been created:

1. `loob-beta/app/api/chat/test-deepseek.ts`: Direct test of the DeepSeek model via Together.ai API.
2. `loob-beta/scripts/test-deepseek.js`: Node.js script to run the test from the command line.

Run the test with:
```bash
node loob-beta/scripts/test-deepseek.js
```

### LLM Tester Integration
The DeepSeek model has been added to the LLM Tester component, which allows testing all configured models from the UI.

## Configuration Requirements
To use the DeepSeek model, ensure the following environment variable is set:

```
TOGETHER_API_KEY=your_together_ai_api_key
```

## Fallback Flow

The current fallback flow for chat completion is now:

1. Selected model (user choice, companion preference, or default)
2. If selected model fails and it's not a DeepSeek model → Try DeepSeek
3. If DeepSeek fails → Try GPT-3.5 Turbo
4. If GPT-3.5 Turbo fails → Try DeepSeek again
5. If DeepSeek fails again → Try Mixtral-8x7B
6. If all models fail → Return error to user

## Compatibility Notes

The DeepSeek model can read and understand the embeddings created by OpenAI's embedding model. This is because:

1. The embeddings are stored in vector format in AstraDB.
2. When retrieving context, the system performs similarity search using these embeddings.
3. The resulting context is then passed as text to the LLM, regardless of which model is used.

This means the DeepSeek model will work correctly with your existing RAG implementation that uses OpenAI embeddings. 