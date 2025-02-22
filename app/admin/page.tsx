import { CollectionsList } from './components/CollectionsList'

export default function AdminPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Database Collections</h1>
      </div>
      <CollectionsList />
    </div>
  )
} 