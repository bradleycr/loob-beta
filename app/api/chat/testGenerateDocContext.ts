import { openai } from '../../../lib/openai-client';
import dotenv from "dotenv"; // Import dotenv
import generateDocContext from "./generateDocContext";
import BaseContextGenerator from "@/lib/companions/contextGenerators/baseContext";
import { getDb } from '../../../lib/db/index';
// Load environment variables from .env.local
dotenv.config({ path: ".env.local" });

async function test() {
  try {
    // Ensure the OpenAI API key exists
    if (!process.env.OPENAI_API_KEY) {
      throw new Error("Missing OpenAI API Key. Ensure OPENAI_API_KEY is set in .env.local.");
    }
    const astraDb = getDb();
    const contextGenerator = new BaseContextGenerator(astraDb as any, openai as any);

    // Example user query
    const latestMessage = "I need speakers for a medium-sized event.";
    console.log("Generating document context for message:", latestMessage);

    const context = await generateDocContext(latestMessage, '/contexts/base', 'base-loob', contextGenerator);
    console.log("Generated Document Context:\n", context);
  } catch (error) {
    console.error("Error during test:", error);
  }
}

test();
