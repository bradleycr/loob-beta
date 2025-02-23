// Edge-compatible AstraDB client specifically for Telegram webhook
// This is a minimal implementation for edge runtime and should not affect the main AstraDB setup
const ASTRA_DB_ENDPOINT = process.env.ASTRA_DB_ENDPOINT!;
const ASTRA_DB_APPLICATION_TOKEN = process.env.ASTRA_DB_APPLICATION_TOKEN!;

export async function telegramEdgeCollection(collectionName: string) {
  const headers = {
    'Content-Type': 'application/json',
    'X-Cassandra-Token': ASTRA_DB_APPLICATION_TOKEN,
  };

  return {
    find: async (query: any) => {
      const response = await fetch(`${ASTRA_DB_ENDPOINT}/api/rest/v2/namespaces/${process.env.ASTRA_DB_NAMESPACE}/collections/${collectionName}/find`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ filter: query }),
      });

      if (!response.ok) {
        throw new Error(`AstraDB find failed: ${response.statusText}`);
      }

      const data = await response.json();
      return data.data || [];
    },

    // For single document queries, use find and take first result
    findFirst: async (query: any) => {
      const response = await fetch(`${ASTRA_DB_ENDPOINT}/api/rest/v2/namespaces/${process.env.ASTRA_DB_NAMESPACE}/collections/${collectionName}/find`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ 
          filter: query,
          options: {
            limit: 1
          }
        }),
      });

      if (!response.ok) {
        throw new Error(`AstraDB findFirst failed: ${response.statusText}`);
      }

      const data = await response.json();
      return (data.data || [])[0] || null;
    },

    updateOne: async (query: any, update: any, options: any = {}) => {
      const response = await fetch(`${ASTRA_DB_ENDPOINT}/api/rest/v2/namespaces/${process.env.ASTRA_DB_NAMESPACE}/collections/${collectionName}/update`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          filter: query,
          update: update,
          options: {
            ...options,
            limit: 1
          }
        }),
      });

      if (!response.ok) {
        throw new Error(`AstraDB updateOne failed: ${response.statusText}`);
      }

      return response.json();
    },

    deleteOne: async (query: any) => {
      const response = await fetch(`${ASTRA_DB_ENDPOINT}/api/rest/v2/namespaces/${process.env.ASTRA_DB_NAMESPACE}/collections/${collectionName}/delete`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          filter: query,
          options: {
            limit: 1
          }
        }),
      });

      if (!response.ok) {
        throw new Error(`AstraDB deleteOne failed: ${response.statusText}`);
      }

      return response.json();
    }
  };
} 