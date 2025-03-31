import { useMemoryGraph } from './useMemoryGraph';

/**
 * React hook for accessing the Knowledge Graph functionality
 * This is a wrapper around useMemoryGraph for backward compatibility
 * @deprecated Use useMemoryGraph directly instead
 */
export const useKnowledgeGraph = () => {
  const memoryGraph = useMemoryGraph();
  
  return {
    isReady: memoryGraph.isReady,
    error: memoryGraph.error,
    
    // Map old methods to new ones
    addMemory: (content: string, source: string, metadata?: Record<string, any>) => {
      return memoryGraph.addMemory({
        content, 
        source: source as 'user' | 'chat' | 'omi' | 'loob',
        metadata
      });
    },
    
    queryMemories: memoryGraph.queryMemories,
    
    getConnections: (memoryId: string) => {
      return memoryGraph.getMemoryGraph(memoryId);
    },
    
    getInsights: async (context: string) => {
      const insights = await memoryGraph.getInsights(context);
      return insights.join('\n');
    }
  };
}; 