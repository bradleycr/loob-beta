import { AstraDB } from "@datastax/astra-db-ts";
import OpenAI from "openai";
import BaseContextGenerator from "@/lib/companions/contextGenerators/baseContext";
import HarmoniContextGenerator from "@/lib/companions/contextGenerators/harmoniContext";
import LogisContextGenerator from "@/lib/companions/contextGenerators/logisContext";
import NexusContextGenerator from "@/lib/companions/contextGenerators/nexusContext";

const COMPANION_TYPES = {
  'base-loob': BaseContextGenerator,
  'harmoni': HarmoniContextGenerator,
  'logis': LogisContextGenerator,
  'nexus': NexusContextGenerator
};

export default async function generateDocContext(
  latestMessage: string,
  astraDb: AstraDB,
  openai: OpenAI,
  contextPath?: string,
  companionType: string = 'base-loob'
): Promise<string> {
  try {
    console.log("=== Starting Context Generation ===");
    console.log(`Companion Type: ${companionType}`);
    console.log(`Context Path: ${contextPath || '/contexts/base'}`);
    console.log(`Message: "${latestMessage.substring(0, 100)}..."`);

    // Validate the companion type
    if (!COMPANION_TYPES[companionType]) {
      console.warn(`Unknown companion type: ${companionType}, falling back to base-loob`);
      companionType = 'base-loob';
    }
    
    // Get the appropriate context generator class
    const ContextGeneratorClass = COMPANION_TYPES[companionType];
    
    // Create an instance of the context generator
    const contextGenerator = new ContextGeneratorClass(astraDb, openai);
    
    // Verify database connection and check library collection
    try {
      const collection = await astraDb.collection("library");
      const count = await collection.count({});
      console.log(`Total documents in library: ${count}`);
    } catch (dbError) {
      console.error("Database connection error:", dbError);
      throw new Error("Failed to connect to database");
    }
    
    // Generate context using the specialized generator
    const context = await contextGenerator.generateContext(latestMessage, contextPath || '/contexts/base');
    
    if (!context) {
      console.log("No context generated - this might indicate a data issue");
      // Return a minimal context to prevent complete hallucination
      return `Note: I should only discuss features and capabilities that I can verify in the available data. Currently, I don't have specific information about ${companionType === 'base-loob' ? 'the app' : 'this topic'}.`;
    }

    console.log("=== Context Generation Complete ===");
    console.log(`Generated context length: ${context.length} characters`);
    
    return context;

  } catch (error) {
    console.error("Error in generateDocContext:", error);
    // Return a safe fallback that prevents hallucination
    return "I apologize, but I'm having trouble accessing the necessary information. I should only make statements about features and capabilities that I can verify.";
  }
}
  