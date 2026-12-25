'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { 
  Database, 
  Users, 
  MessageSquare, 
  Settings,
  LogOut,
  Map
} from 'lucide-react'

const navigation = [
  { name: 'Collections', href: '/admin', icon: Database },
  { name: 'Users', href: '/admin/users', icon: Users },
  { name: 'Loobricates', href: '/admin/loobricates', icon: Map },
  { name: 'Messages', href: '/admin/messages', icon: MessageSquare },
  { name: 'Settings', href: '/admin/settings', icon: Settings },
]

export function AdminSidebar() {
  const pathname = usePathname()
  const router = useRouter()

  const handleLogout = async (e: React.MouseEvent) => {
    e.preventDefault()
    try {
      await fetch('/api/admin/logout', { method: 'POST' })
    } finally {
      router.push('/admin/login')
      router.refresh()
    }
  }

  return (
    <div className="flex flex-col h-full w-64 bg-background-secondary border-r border-border-primary">
      <div className="flex items-center justify-center h-16 border-b border-border-primary">
        <h2 className="text-xl font-semibold text-text-primary">Admin Dashboard</h2>
      </div>
      <nav className="flex-1 overflow-y-auto">
        <ul className="p-4 space-y-2">
          {navigation.map((item) => {
            const isActive = pathname === item.href
            return (
              <li key={item.name}>
                <Link
                  href={item.href}
                  className={`flex items-center px-4 py-2 text-sm rounded-lg transition-colors ${
                    isActive
                      ? 'bg-background-soft text-brand-peach'
                      : 'text-text-secondary hover:bg-background-soft hover:text-text-primary'
                  }`}
                >
                  <item.icon className="w-5 h-5 mr-3" />
                  {item.name}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
      <div className="p-4 border-t border-border-primary">
        <a
          href="/admin/login"
          onClick={handleLogout}
          className="flex items-center w-full px-4 py-2 text-sm text-red-400 rounded-lg hover:bg-background-soft transition-colors"
        >
          <LogOut className="w-5 h-5 mr-3" />
          Logout
        </a>
      </div>
    </div>
  )
} 