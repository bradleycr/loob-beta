import { LoobricatesList } from '../components/LoobricatesList'

export default function LoobricatesPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-text-primary">Loobricates</h1>
      </div>
      <LoobricatesList />
    </div>
  )
} 