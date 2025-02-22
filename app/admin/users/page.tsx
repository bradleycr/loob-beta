import { UsersList } from '../components/UsersList'

export default function UsersPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-text-primary">User Accounts</h1>
      </div>
      <UsersList />
    </div>
  )
} 