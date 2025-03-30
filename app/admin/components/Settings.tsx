'use client';

import { FaCog, FaBuilding, FaTools, FaGamepad, FaHeart, FaLock } from 'react-icons/fa';
import { useState } from 'react';

// Define Dropdown component
const Dropdown = ({ fieldId, label, options, value, onSelect }) => {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={fieldId} className="text-sm font-medium text-gray-300">
        {label}
      </label>
      <select 
        id={fieldId}
        value={value}
        onChange={(e) => onSelect(e.target.value)}
        className="bg-gray-800 border border-gray-700 text-white rounded-md px-3 py-2"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
};

// Define Toggle component
const Toggle = ({ enabled, label, onChange }) => {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm font-medium text-gray-300">{label}</span>
      <button
        type="button"
        onClick={onChange}
        className={`relative inline-flex h-6 w-11 items-center rounded-full ${
          enabled ? 'bg-indigo-600' : 'bg-gray-700'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
            enabled ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
};

// Mock data and state for the example
const llmOptions = [
  { label: 'GPT-3.5 Turbo', value: 'gpt-3.5-turbo' },
  { label: 'GPT-4', value: 'gpt-4' },
];

const Settings = () => {
  const [selectedLlm, setSelectedLlm] = useState('gpt-3.5-turbo');
  const [rag, setRag] = useState(true);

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

  return (
    <div className="space-y-6 p-4">
      <h2 className="text-2xl font-bold text-white">Settings</h2>
      
      <div className="grid gap-6">
        {settingsSections.map((section) => (
          <div key={section.id} className="bg-gray-900 rounded-lg p-4">
            <div className="flex items-center gap-3 mb-4">
              {section.icon}
              <h3 className="text-xl font-semibold">{section.title}</h3>
            </div>
            {section.content}
          </div>
        ))}
      </div>
    </div>
  );
};

export default Settings; 