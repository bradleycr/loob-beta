'use client';

'use client'

import { useState, useEffect } from 'react'
import { Loader2 } from 'lucide-react'

interface FieldSchema {
  name: string
  type: string
  isRequired: boolean
  example: any
  description?: string
}

interface SchemaViewerProps {
  collectionName: string
  documents: any[]
}

export function SchemaViewer({ collectionName, documents }: SchemaViewerProps) {
  const [schema, setSchema] = useState<FieldSchema[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    analyzeSchema(documents)
  }, [documents])

  const analyzeSchema = (docs: any[]) => {
    if (!docs.length) {
      setLoading(false)
      return
    }

    const fieldMap = new Map<string, Set<string>>()
    const requiredFields = new Set<string>()
    const examples = new Map<string, any>()

    // First pass: collect all possible fields and their types
    docs.forEach(doc => {
      Object.entries(doc).forEach(([key, value]) => {
        if (!fieldMap.has(key)) {
          fieldMap.set(key, new Set())
        }
        fieldMap.get(key)?.add(typeof value)
        
        // Store first non-null example
        if (value != null && !examples.has(key)) {
          examples.set(key, value)
        }
      })
    })

    // Second pass: determine required fields
    docs.forEach(doc => {
      fieldMap.forEach((_, key) => {
        if (doc.hasOwnProperty(key)) {
          requiredFields.add(key)
        }
      })
    })

    // Convert to schema format
    const schemaFields: FieldSchema[] = Array.from(fieldMap.entries())
      .map(([name, types]) => {
        const typeArray = Array.from(types)
        let type = typeArray.join(' | ')
        
        // Special handling for arrays and objects
        const example = examples.get(name)
        if (Array.isArray(example)) {
          type = `array<${typeof example[0]}>`
        } else if (type === 'object') {
          type = 'object'
        }

        return {
          name,
          type,
          isRequired: requiredFields.has(name),
          example: examples.get(name),
          description: getFieldDescription(name, type)
        }
      })
      .sort((a, b) => {
        // Sort required fields first, then alphabetically
        if (a.isRequired !== b.isRequired) {
          return a.isRequired ? -1 : 1
        }
        return a.name.localeCompare(b.name)
      })

    setSchema(schemaFields)
    setLoading(false)
  }

  const getFieldDescription = (name: string, type: string): string => {
    // Common field descriptions
    const descriptions: { [key: string]: string } = {
      _id: 'Unique identifier for the document',
      createdAt: 'Timestamp when the document was created',
      updatedAt: 'Timestamp when the document was last updated',
      userId: 'Reference to the user who owns this document',
      name: 'Name or title of the item',
      description: 'Detailed description of the item',
      email: 'Email address',
      type: 'Type or category of the item',
      status: 'Current status of the item',
      tags: 'Array of tags or labels',
      metadata: 'Additional metadata stored as an object',
    }

    return descriptions[name] || `Field of type ${type}`
  }

  if (loading) {
    return (
      <div className="flex justify-center items-center h-32 bg-background-soft rounded-lg">
        <Loader2 className="w-6 h-6 animate-spin text-text-primary" />
      </div>
    )
  }

  return (
    <div className="glass-effect rounded-lg overflow-hidden">
      <div className="px-4 py-5 sm:px-6 border-b border-border-primary">
        <h3 className="text-lg leading-6 font-medium text-text-primary">
          Collection Schema: {collectionName}
        </h3>
        <p className="mt-1 max-w-2xl text-sm text-text-secondary">
          Analyzed from {documents.length} documents
        </p>
      </div>
      <div className="border-t border-border-primary">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border-primary">
            <thead className="bg-background-secondary">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-text-secondary uppercase tracking-wider">
                  Field Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-text-secondary uppercase tracking-wider">
                  Type
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-text-secondary uppercase tracking-wider">
                  Required
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-text-secondary uppercase tracking-wider">
                  Description
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-text-secondary uppercase tracking-wider">
                  Example
                </th>
              </tr>
            </thead>
            <tbody className="bg-background-soft divide-y divide-border-primary">
              {schema.map((field) => (
                <tr key={field.name} className="hover:bg-background-secondary transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-text-primary">
                    {field.name}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-text-secondary">
                    <code className="bg-background-secondary px-2 py-1 rounded text-brand-peach">
                      {field.type}
                    </code>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    {field.isRequired ? (
                      <span className="text-brand-rose">Yes</span>
                    ) : (
                      <span className="text-text-tertiary">No</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-sm text-text-secondary">
                    {field.description}
                  </td>
                  <td className="px-6 py-4 text-sm">
                    <code className="text-xs text-text-tertiary">
                      {typeof field.example === 'object'
                        ? JSON.stringify(field.example).slice(0, 50) + '...'
                        : String(field.example).slice(0, 50)}
                    </code>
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