'use client';

import { CollectionDetail } from '../../components/CollectionDetail'
import { SchemaViewer } from '../../components/SchemaViewer'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

export default function CollectionPage({
  params,
}: {
  params: { name: string }
}) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Collection: {params.name}</h1>
      </div>

      <Tabs defaultValue="data" className="w-full">
        <TabsList>
          <TabsTrigger value="data">Data</TabsTrigger>
          <TabsTrigger value="schema">Schema</TabsTrigger>
          <TabsTrigger value="api">API Reference</TabsTrigger>
        </TabsList>

        <TabsContent value="data">
          <CollectionDetail collectionName={params.name} />
        </TabsContent>

        <TabsContent value="schema">
          <SchemaViewer collectionName={params.name} documents={[]} />
        </TabsContent>

        <TabsContent value="api">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold mb-4">API Endpoints</h2>
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-medium">GET /api/{params.name}</h3>
                <p className="text-gray-600 mt-1">Retrieve documents from the collection</p>
                <pre className="bg-gray-50 p-4 rounded-md mt-2">
                  {`fetch('/api/${params.name}', {
  method: 'GET',
  headers: {
    'Authorization': 'Bearer YOUR_API_TOKEN'
  }
})`}
                </pre>
              </div>

              <div>
                <h3 className="text-lg font-medium">POST /api/{params.name}</h3>
                <p className="text-gray-600 mt-1">Create a new document</p>
                <pre className="bg-gray-50 p-4 rounded-md mt-2">
                  {`fetch('/api/${params.name}', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer YOUR_API_TOKEN',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    // Your document data
  })
})`}
                </pre>
              </div>

              <div>
                <h3 className="text-lg font-medium">PATCH /api/{params.name}/:id</h3>
                <p className="text-gray-600 mt-1">Update an existing document</p>
                <pre className="bg-gray-50 p-4 rounded-md mt-2">
                  {`fetch('/api/${params.name}/:id', {
  method: 'PATCH',
  headers: {
    'Authorization': 'Bearer YOUR_API_TOKEN',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    // Updated fields
  })
})`}
                </pre>
              </div>

              <div>
                <h3 className="text-lg font-medium">DELETE /api/{params.name}/:id</h3>
                <p className="text-gray-600 mt-1">Delete a document</p>
                <pre className="bg-gray-50 p-4 rounded-md mt-2">
                  {`fetch('/api/${params.name}/:id', {
  method: 'DELETE',
  headers: {
    'Authorization': 'Bearer YOUR_API_TOKEN'
  }
})`}
                </pre>
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
} 