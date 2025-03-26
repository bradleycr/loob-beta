'use client';

'use client'

import { useEffect, useState } from 'react'
import { Loader2, MapPin, Tag, Calendar, Link as LinkIcon } from 'lucide-react'
import Link from 'next/link'

interface Loobricate {
  _id: string
  name: string
  description: string
  type: string
  location: string
  tags: string[]
  connectedUsers: string[]
  createdAt: string
  lat: number
  lon: number
}

interface Pagination {
  total: number
  page: number
  limit: number
  totalPages: number
}

export function LoobricatesList() {
  const [loobricates, setLoobricates] = useState<Loobricate[]>([])
  const [pagination, setPagination] = useState<Pagination>({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 0
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchLoobricates(pagination.page)
  }, [])

  const fetchLoobricates = async (page: number) => {
    try {
      setLoading(true)
      const response = await fetch(`/api/admin/loobricates?page=${page}&limit=${pagination.limit}`)
      if (!response.ok) throw new Error('Failed to fetch loobricates')
      const data = await response.json()
      setLoobricates(data.loobricates)
      setPagination(data.pagination)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred')
    } finally {
      setLoading(false)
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
                  Loobricate
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-text-secondary uppercase tracking-wider">
                  Location
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-text-secondary uppercase tracking-wider">
                  Type & Tags
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-text-secondary uppercase tracking-wider">
                  Connected
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-text-secondary uppercase tracking-wider">
                  Created
                </th>
              </tr>
            </thead>
            <tbody className="bg-background-soft divide-y divide-border-primary">
              {loobricates.map((loobricate) => (
                <tr key={loobricate._id} className="hover:bg-background-secondary transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <div className="ml-4">
                        <div className="text-sm font-medium text-text-primary">
                          {loobricate.name}
                        </div>
                        <div className="text-sm text-text-secondary">
                          {loobricate.description.slice(0, 50)}...
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-text-secondary flex items-center gap-1">
                      <MapPin className="w-4 h-4" />
                      <Link 
                        href={`https://maps.google.com/?q=${loobricate.lat},${loobricate.lon}`}
                        target="_blank"
                        className="hover:text-brand-peach transition-colors"
                      >
                        {loobricate.location}
                        <LinkIcon className="w-3 h-3 inline ml-1" />
                      </Link>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-text-secondary">
                      <div className="font-medium text-brand-rose mb-1">
                        {loobricate.type}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {loobricate.tags.map((tag, index) => (
                          <span 
                            key={index}
                            className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-background-secondary text-text-secondary"
                          >
                            <Tag className="w-3 h-3 mr-1" />
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-text-secondary">
                    {loobricate.connectedUsers.length} users
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-text-secondary flex items-center gap-1">
                      <Calendar className="w-4 h-4" />
                      {new Date(loobricate.createdAt).toLocaleDateString()}
                    </div>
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
            {pagination.total} loobricates
          </span>
        </div>
        <div className="flex space-x-2">
          <button
            onClick={() => fetchLoobricates(pagination.page - 1)}
            disabled={pagination.page === 1}
            className="inline-flex items-center px-3 py-2 border border-border-primary rounded-md text-sm font-medium text-text-primary bg-background-secondary hover:bg-background-soft disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Previous
          </button>
          <button
            onClick={() => fetchLoobricates(pagination.page + 1)}
            disabled={pagination.page === pagination.totalPages}
            className="inline-flex items-center px-3 py-2 border border-border-primary rounded-md text-sm font-medium text-text-primary bg-background-secondary hover:bg-background-soft disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  )
} 