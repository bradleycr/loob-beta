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
    findOne: async (query: any) => {
      const response = await fetch(`${ASTRA_DB_ENDPOINT}/api/rest/v2/namespaces/${process.env.ASTRA_DB_NAMESPACE}/collections/${collectionName}/find-one`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ filter: query }),
      });

      if (!response.ok) {
        throw new Error(`AstraDB findOne failed: ${response.statusText}`);
      }

      return response.json();
    },

    updateOne: async (query: any, update: any) => {
      const response = await fetch(`${ASTRA_DB_ENDPOINT}/api/rest/v2/namespaces/${process.env.ASTRA_DB_NAMESPACE}/collections/${collectionName}/update-one`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          filter: query,
          update: update,
        }),
      });

      if (!response.ok) {
        throw new Error(`AstraDB updateOne failed: ${response.statusText}`);
      }

      return response.json();
    },
  };
} 