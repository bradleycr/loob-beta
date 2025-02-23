// Edge-compatible AstraDB client specifically for Telegram webhook
// This is a minimal implementation for edge runtime and should not affect the main AstraDB setup
const ASTRA_DB_ENDPOINT = process.env.ASTRA_DB_ENDPOINT!;
const ASTRA_DB_APPLICATION_TOKEN = process.env.ASTRA_DB_APPLICATION_TOKEN!;

export async function telegramEdgeCollection(collectionName: string) {
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${ASTRA_DB_APPLICATION_TOKEN}`,
  };

  const baseUrl = `${ASTRA_DB_ENDPOINT}/api/rest/v2/namespaces/${process.env.ASTRA_DB_NAMESPACE}/collections/${collectionName}`;

  return {
    find: async (query: any) => {
      try {
        const response = await fetch(`${baseUrl}/find`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ 
            filter: query
          }),
        });

        if (!response.ok) {
          throw new Error(`AstraDB find failed: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        return data.data || [];
      } catch (error) {
        console.error('AstraDB find error:', error);
        throw error;
      }
    },

    findFirst: async (query: any) => {
      try {
        // For user queries, we know there should only be one match
        const response = await fetch(`${baseUrl}/find`, {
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
          throw new Error(`AstraDB find failed: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        return (data.data || [])[0] || null;
      } catch (error) {
        console.error('AstraDB findFirst error:', error);
        throw error;
      }
    },

    updateOne: async (query: any, update: any) => {
      try {
        const response = await fetch(`${baseUrl}/update`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            filter: query,
            update: update,
            options: {
              limit: 1
            }
          }),
        });

        if (!response.ok) {
          throw new Error(`AstraDB updateOne failed: ${response.status} ${response.statusText}`);
        }

        return response.json();
      } catch (error) {
        console.error('AstraDB updateOne error:', error);
        throw error;
      }
    },

    deleteOne: async (query: any) => {
      try {
        const response = await fetch(`${baseUrl}/delete`, {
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
          throw new Error(`AstraDB deleteOne failed: ${response.status} ${response.statusText}`);
        }

        return response.json();
      } catch (error) {
        console.error('AstraDB deleteOne error:', error);
        throw error;
      }
    },

    insertOne: async (document: any) => {
      try {
        const response = await fetch(`${baseUrl}/insert`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            document: {
              ...document,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            }
          }),
        });

        if (!response.ok) {
          throw new Error(`AstraDB insertOne failed: ${response.status} ${response.statusText}`);
        }

        return response.json();
      } catch (error) {
        console.error('AstraDB insertOne error:', error);
        throw error;
      }
    }
  };
} 