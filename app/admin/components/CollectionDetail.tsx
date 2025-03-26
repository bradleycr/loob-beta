'use client';

'use client'

import { useEffect, useState } from 'react'
import { Loader2, ChevronLeft, ChevronRight, Save, X } from 'lucide-react'

interface Document {
  _id: string
  [key: string]: any
}

interface Pagination {
  total: number
  page: number
  limit: number
  totalPages: number
}

interface CollectionDetailProps {
  collectionName: string
}

export function CollectionDetail({ collectionName }: CollectionDetailProps) {
  const [documents, setDocuments] = useState<Document[]>([])
  const [pagination, setPagination] = useState<Pagination>({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 0
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editingDoc, setEditingDoc] = useState<Document | null>(null)
  const [editedValues, setEditedValues] = useState<{[key: string]: any}>({})

  useEffect(() => {
    fetchDocuments(pagination.page)
  }, [collectionName])

  const fetchDocuments = async (page: number) => {
    try {
      setLoading(true)
      const response = await fetch(
        `/api/admin/collections/${collectionName}?page=${page}&limit=${pagination.limit}`
      )
      if (!response.ok) throw new Error('Failed to fetch documents')
      const data = await response.json()
      setDocuments(data.documents)
      setPagination(data.pagination)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred')
    } finally {
      setLoading(false)
    }
  }

  const handleEdit = (doc: Document) => {
    setEditingDoc(doc)
    setEditedValues(doc)
  }

  const handleSave = async () => {
    if (!editingDoc) return

    try {
      const response = await fetch(`/api/admin/collections/${collectionName}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          documentId: editingDoc._id,
          updates: editedValues,
        }),
      })

      if (!response.ok) throw new Error('Failed to update document')
      
      // Refresh the documents
      fetchDocuments(pagination.page)
      setEditingDoc(null)
      setEditedValues({})
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update document')
    }
  }

  const handleCancel = () => {
    setEditingDoc(null)
    setEditedValues({})
  }

  const handleValueChange = (key: string, value: any) => {
    setEditedValues(prev => ({
      ...prev,
      [key]: value
    }))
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
                  ID
                </th>
                {documents[0] && Object.keys(documents[0])
                  .filter(key => key !== '_id')
                  .map(key => (
                    <th
                      key={key}
                      className="px-6 py-3 text-left text-xs font-medium text-text-secondary uppercase tracking-wider"
                    >
                      {key}
                    </th>
                  ))}
                <th className="px-6 py-3 text-right text-xs font-medium text-text-secondary uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-background-soft divide-y divide-border-primary">
              {documents.map(doc => (
                <tr key={doc._id} className="hover:bg-background-secondary transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-text-secondary">
                    {doc._id}
                  </td>
                  {Object.entries(doc)
                    .filter(([key]) => key !== '_id')
                    .map(([key, value]) => (
                      <td key={key} className="px-6 py-4 whitespace-nowrap text-sm text-text-primary">
                        {editingDoc?._id === doc._id ? (
                          <input
                            type="text"
                            value={editedValues[key] || ''}
                            onChange={(e) => handleValueChange(key, e.target.value)}
                            className="w-full p-1 bg-background-secondary border border-border-primary rounded text-text-primary"
                          />
                        ) : (
                          typeof value === 'object' ? JSON.stringify(value) : String(value)
                        )}
                      </td>
                    ))}
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    {editingDoc?._id === doc._id ? (
                      <div className="flex justify-end space-x-2">
                        <button
                          onClick={handleSave}
                          className="text-brand-peach hover:text-brand-peach-light transition-colors p-2 rounded-md hover:bg-background-secondary"
                        >
                          <Save className="w-5 h-5" />
                        </button>
                        <button
                          onClick={handleCancel}
                          className="text-red-400 hover:text-red-300 transition-colors p-2 rounded-md hover:bg-background-secondary"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => handleEdit(doc)}
                        className="text-brand-rose hover:text-brand-rose-light transition-colors"
                      >
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      <div className="flex justify-between items-center glass-effect px-4 py-3 rounded-lg">
        <div className="flex items-center space-x-2">
          <span className="text-sm text-text-secondary">
            Showing {((pagination.page - 1) * pagination.limit) + 1} to{' '}
            {Math.min(pagination.page * pagination.limit, pagination.total)} of{' '}
            {pagination.total} results
          </span>
        </div>
        <div className="flex space-x-2">
          <button
            onClick={() => fetchDocuments(pagination.page - 1)}
            disabled={pagination.page === 1}
            className="inline-flex items-center px-3 py-2 border border-border-primary rounded-md text-sm font-medium text-text-primary bg-background-secondary hover:bg-background-soft disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>
          <button
            onClick={() => fetchDocuments(pagination.page + 1)}
            disabled={pagination.page === pagination.totalPages}
            className="inline-flex items-center px-3 py-2 border border-border-primary rounded-md text-sm font-medium text-text-primary bg-background-secondary hover:bg-background-soft disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )
} 