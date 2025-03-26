'use client';

'use client'

import { useEffect, useState } from 'react'
import { Loader2, Trash2, Edit2 } from 'lucide-react'
import Link from 'next/link'

interface Collection {
  name: string
  count: number
  size: number
}

export function CollectionsList() {
  const [collections, setCollections] = useState<Collection[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchCollections()
  }, [])

  const fetchCollections = async () => {
    try {
      const response = await fetch('/api/admin/collections')
      if (!response.ok) throw new Error('Failed to fetch collections')
      const data = await response.json()
      setCollections(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred')
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (collectionName: string) => {
    if (!confirm(`Are you sure you want to delete ${collectionName}?`)) return

    try {
      const response = await fetch(`/api/admin/collections/${collectionName}`, {
        method: 'DELETE',
      })
      if (!response.ok) throw new Error('Failed to delete collection')
      fetchCollections()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete collection')
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64 bg-background-soft rounded-lg">
        <Loader2 className="w-8 h-8 animate-spin text-text-primary" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-red-900/50 border border-red-500 text-red-200 p-4 rounded-lg">
        <p>{error}</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="glass-effect rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border-primary">
            <thead className="bg-background-secondary">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-text-secondary uppercase tracking-wider">
                  Collection Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-text-secondary uppercase tracking-wider">
                  Document Count
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-text-secondary uppercase tracking-wider">
                  Size
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-text-secondary uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-background-soft divide-y divide-border-primary">
              {collections.map((collection) => (
                <tr key={collection.name} className="hover:bg-background-secondary transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <Link 
                      href={`/admin/collections/${collection.name}`}
                      className="text-brand-peach hover:text-brand-peach-light transition-colors"
                    >
                      {collection.name}
                    </Link>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-text-primary">
                    {collection.count.toLocaleString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-text-primary">
                    {(collection.size / 1024 / 1024).toFixed(2)} MB
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right">
                    <div className="flex justify-end space-x-2">
                      <Link
                        href={`/admin/collections/${collection.name}/edit`}
                        className="text-brand-rose hover:text-brand-rose-light transition-colors p-2 rounded-md hover:bg-background-secondary"
                      >
                        <Edit2 className="w-5 h-5" />
                      </Link>
                      <button
                        onClick={() => handleDelete(collection.name)}
                        className="text-red-400 hover:text-red-300 transition-colors p-2 rounded-md hover:bg-background-secondary"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
} 