'use client';

import { FaCog, FaBuilding, FaTools, FaGamepad, FaHeart, FaLock } from 'react-icons/fa';

const settingsSections = [
  {
    id: 'general',
    title: 'General Settings',
    icon: <FaCog className="text-lg" />,
    content: (
      <div className="space-y-4">
        <div className="flex flex-col gap-2">
          <Dropdown
            fieldId="llm"
            label="LLM Model"
            options={llmOptions}
            value={selectedLlm}
            onSelect={setSelectedLlm}
          />
          <Toggle
            enabled={rag}
            label="Enable vector content (RAG)"
            onChange={() => setRag(!rag)}
          />
        </div>
      </div>
    )
  },
  {
    id: 'admin',
    title: 'Admin Access',
    icon: <FaLock className="text-lg" />,
    content: (
      <div className="space-y-4">
        <div className="bg-gray-800 p-4 rounded-md">
          <h3 className="text-lg font-medium mb-2">Admin Dashboard</h3>
          <p className="text-gray-300 mb-3">
            Access the admin dashboard to manage your AstraDB collections and data.
          </p>
          <div className="space-y-2">
            <button
              className="base-button w-full"
              onClick={() => window.open('/admin/login', '_blank')}
            >
              Open Admin Dashboard
            </button>
            <p className="text-sm text-gray-400">
              Direct URL: <code className="bg-gray-700 px-2 py-1 rounded">/admin/login</code>
            </p>
          </div>
        </div>
      </div>
    )
  }
]; 