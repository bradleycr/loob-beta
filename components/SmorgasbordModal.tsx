'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface SmorgasbordItem {
  id: string;
  category: string;
  label: string;
  description: string;
  intensity?: number;
  status: 'yes' | 'no' | 'maybe' | 'future' | 'custom';
  customLabel?: string;
  notes?: string;
  partnerStatus?: 'yes' | 'no' | 'maybe' | 'future' | 'custom';
  partnerIntensity?: number;
  partnerNotes?: string;
  isCustom?: boolean;
}

interface SmorgasbordModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: SmorgasbordItem[];
  onItemsChange: (items: SmorgasbordItem[]) => void;
}

export const SmorgasbordModal: React.FC<SmorgasbordModalProps> = ({
  isOpen,
  onClose,
  items,
  onItemsChange
}) => {
  const categories = Array.from(new Set(items.map(item => item.category)));
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<SmorgasbordItem | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  
  // Collaboration state
  const [isCollaborationMode, setIsCollaborationMode] = useState(false);
  const [partnerName, setPartnerName] = useState('');
  const [partnerCode, setPartnerCode] = useState('');
  const [collaborationId, setCollaborationId] = useState<string | null>(null);
  const [collaborationStatus, setCollaborationStatus] = useState<'idle' | 'creating' | 'joining' | 'active' | 'error'>('idle');
  const [collaborationError, setCollaborationError] = useState<string | null>(null);
  const [showCustomForm, setShowCustomForm] = useState(false);
  
  useEffect(() => {
    if (categories.length > 0 && !selectedCategory) {
      setSelectedCategory(categories[0]);
    }
  }, [categories, selectedCategory]);

  // Function to generate a unique collaboration ID
  const generateCollaborationId = () => {
    return `smorg-${Math.random().toString(36).substring(2, 9)}`;
  };
  
  // Start a new collaboration session
  const startCollaboration = () => {
    if (!partnerName) {
      setCollaborationError('Please enter your partner\'s name');
      return;
    }
    
    setCollaborationStatus('creating');
    
    // Create a new collaboration ID
    const newCollabId = generateCollaborationId();
    setCollaborationId(newCollabId);
    
    // In a real implementation, this would save to a database or server
    // For now, we'll simulate with local state
    setTimeout(() => {
      setCollaborationStatus('active');
      setCollaborationError(null);
      
      // Initialize partner responses as empty
      onItemsChange(items.map(item => ({
        ...item,
        partnerStatus: 'maybe',
        partnerIntensity: 50,
        partnerNotes: ''
      })));
    }, 1000);
  };
  
  // Join an existing collaboration
  const joinCollaboration = () => {
    if (!partnerName) {
      setCollaborationError('Please enter your partner\'s name');
      return;
    }
    
    if (!partnerCode) {
      setCollaborationError('Please enter a collaboration code');
      return;
    }
    
    setCollaborationStatus('joining');
    
    // In a real implementation, this would validate with a server
    // For now, we'll simulate with a timeout
    setTimeout(() => {
      // Check if the code matches our expected format
      if (partnerCode.startsWith('smorg-') && partnerCode.length >= 10) {
        setCollaborationId(partnerCode);
        setCollaborationStatus('active');
        setCollaborationError(null);
        
        // Simulate receiving partner data
        // In a real implementation, this would fetch from a server
        onItemsChange(items.map(item => ({
          ...item,
          partnerStatus: ['yes', 'no', 'maybe', 'future'][Math.floor(Math.random() * 4)] as 'yes' | 'no' | 'maybe' | 'future',
          partnerIntensity: Math.floor(Math.random() * 101),
          partnerNotes: Math.random() > 0.5 ? `Some thoughts from ${partnerName}...` : ''
        })));
      } else {
        setCollaborationStatus('error');
        setCollaborationError('Invalid collaboration code');
      }
    }, 1500);
  };
  
  // Exit collaboration mode
  const exitCollaboration = () => {
    setIsCollaborationMode(false);
    setPartnerName('');
    setPartnerCode('');
    setCollaborationId(null);
    setCollaborationStatus('idle');
    setCollaborationError(null);
    
    // Reset partner data
    onItemsChange(items.map(item => ({
      ...item,
      partnerStatus: undefined,
      partnerIntensity: undefined,
      partnerNotes: undefined
    })));
  };
  
  // Collaboration UI component
  const CollaborationPanel = () => {
    if (!isCollaborationMode) {
      return (
        <div className="p-4 bg-gray-800 rounded-lg mb-4">
          <h3 className="text-lg font-medium mb-2">Relationship Collaboration</h3>
          <p className="text-sm text-gray-300 mb-3">
            Share and compare your preferences with a partner to better understand each other's relationship desires.
          </p>
          <div className="flex gap-3 mt-3">
            <input
              type="text"
              placeholder="Partner's name"
              className="flex-1 p-2 bg-gray-700 rounded text-white"
              value={partnerName}
              onChange={(e) => setPartnerName(e.target.value)}
            />
            <button
              onClick={() => setIsCollaborationMode(true)}
              className="px-4 py-2 bg-pink-500/20 hover:bg-pink-500/30 text-pink-300 border border-pink-500/30 rounded-lg transition-colors"
            >
              Start Collaboration
            </button>
          </div>
        </div>
      );
    }
    
    if (collaborationStatus === 'idle' || collaborationStatus === 'error') {
      return (
        <div className="p-4 bg-gray-800 rounded-lg mb-4">
          <h3 className="text-lg font-medium mb-2">Collaboration with {partnerName}</h3>
          
          {collaborationError && (
            <div className="mb-3 px-3 py-2 bg-red-500/20 text-red-400 rounded-md text-sm">
              {collaborationError}
            </div>
          )}
          
          <div className="flex mb-3 gap-3">
            <div className="w-1/2">
              <p className="text-sm text-gray-300 mb-2">Create a new session:</p>
              <button
                onClick={startCollaboration}
                className="w-full px-4 py-2 bg-pink-500/20 hover:bg-pink-500/30 text-pink-300 border border-pink-500/30 rounded-lg transition-colors"
              >
                Create & Share
              </button>
            </div>
            <div className="w-1/2">
              <p className="text-sm text-gray-300 mb-2">Or join an existing one:</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Enter code"
                  className="flex-1 p-2 bg-gray-700 rounded text-white text-sm"
                  value={partnerCode}
                  onChange={(e) => setPartnerCode(e.target.value)}
                />
                <button
                  onClick={joinCollaboration}
                  className="px-3 py-2 bg-gray-600 hover:bg-gray-500 rounded-lg transition-colors"
                >
                  Join
                </button>
              </div>
            </div>
          </div>
          
          <div className="flex justify-end">
            <button
              onClick={exitCollaboration}
              className="text-sm text-gray-400 hover:text-white"
            >
              Cancel
            </button>
          </div>
        </div>
      );
    }
    
    if (collaborationStatus === 'creating' || collaborationStatus === 'joining') {
      return (
        <div className="p-4 bg-gray-800 rounded-lg mb-4">
          <div className="flex items-center justify-center py-4">
            <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-pink-500 mr-3"></div>
            <span>
              {collaborationStatus === 'creating' ? 'Creating collaboration...' : 'Joining collaboration...'}
            </span>
          </div>
        </div>
      );
    }
    
    if (collaborationStatus === 'active') {
      return (
        <div className="p-4 bg-gray-800 rounded-lg mb-4">
          <div className="flex justify-between items-center mb-2">
            <h3 className="text-lg font-medium">Collaborating with {partnerName}</h3>
            <button
              onClick={exitCollaboration}
              className="text-sm px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded transition-colors"
            >
              Exit
            </button>
          </div>
          
          {collaborationId && (
            <div className="mb-3">
              <p className="text-sm text-gray-300 mb-1">Share this code with your partner:</p>
              <div className="flex">
                <code className="bg-gray-900 px-3 py-2 rounded-l font-mono text-pink-400 flex-1 overflow-x-auto">
                  {collaborationId}
                </code>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(collaborationId);
                    // Show a toast or some feedback here
                  }}
                  className="bg-gray-700 hover:bg-gray-600 px-3 rounded-r"
                  title="Copy to clipboard"
                >
                  Copy
                </button>
              </div>
            </div>
          )}
          
          <div className="grid grid-cols-4 gap-2 mt-4">
            <div className="text-center">
              <div className="text-green-500 font-bold text-lg mb-1">
                {items.filter(i => i.status === 'yes').length}
              </div>
              <div className="text-xs text-gray-400">Your Yes</div>
            </div>
            <div className="text-center">
              <div className="text-yellow-500 font-bold text-lg mb-1">
                {items.filter(i => i.status === 'maybe').length}
              </div>
              <div className="text-xs text-gray-400">Your Maybe</div>
            </div>
            <div className="text-center">
              <div className="text-green-500 font-bold text-lg mb-1">
                {items.filter(i => i.partnerStatus === 'yes').length}
              </div>
              <div className="text-xs text-gray-400">Partner Yes</div>
            </div>
            <div className="text-center">
              <div className="text-yellow-500 font-bold text-lg mb-1">
                {items.filter(i => i.partnerStatus === 'maybe').length}
              </div>
              <div className="text-xs text-gray-400">Partner Maybe</div>
            </div>
          </div>
          
          <div className="mt-4">
            <p className="text-sm text-gray-300 mb-2">Mutual interests:</p>
            <div className="flex flex-wrap gap-2">
              {items
                .filter(i => i.status === 'yes' && i.partnerStatus === 'yes')
                .map(item => (
                  <span 
                    key={item.id}
                    className="px-2 py-1 bg-green-500/20 text-green-400 rounded-full text-xs cursor-pointer"
                    onClick={() => {
                      setSelectedCategory(item.category);
                      setTimeout(() => handleOpenDetails(item), 100);
                    }}
                  >
                    {item.label}
                  </span>
                ))}
              {items.filter(i => i.status === 'yes' && i.partnerStatus === 'yes').length === 0 && (
                <span className="text-sm text-gray-400">None found yet</span>
              )}
            </div>
          </div>
        </div>
      );
    }
    
    return null;
  };

  const toggleStatus = (id: string) => {
    onItemsChange(items.map(item => {
      if (item.id !== id) return item;
      const statuses: ('yes' | 'no' | 'maybe' | 'future' | 'custom')[] = ['yes', 'no', 'maybe', 'future'];
      const currentIndex = statuses.indexOf(item.status);
      const nextStatus = statuses[(currentIndex + 1) % statuses.length];
      return { ...item, status: nextStatus };
    }));
  };

  const updateIntensity = (id: string, intensity: number) => {
    onItemsChange(items.map(item =>
      item.id === id ? { ...item, intensity } : item
    ));
  };

  const addCustomItem = (newItem: SmorgasbordItem) => {
    onItemsChange([...items, newItem]);
    setShowCustomForm(false);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'yes': return 'bg-green-500 text-white';
      case 'no': return 'bg-red-500 text-white';
      case 'maybe': return 'bg-yellow-500 text-black';
      case 'future': return 'bg-blue-500 text-white';
      default: return 'bg-gray-500 text-white';
    }
  };
  
  const getStatusTextColor = (status: string) => {
    switch (status) {
      case 'yes': return 'text-green-500';
      case 'no': return 'text-red-500';
      case 'maybe': return 'text-yellow-500';
      case 'future': return 'text-blue-500';
      default: return 'text-gray-500';
    }
  };

  const handleOpenDetails = (item: SmorgasbordItem) => {
    setSelectedItem(item);
    setDetailsOpen(true);
  };

  const handleCloseDetails = () => {
    setDetailsOpen(false);
    setSelectedItem(null);
  };

  // Function to get items for the selected category
  const selectedItems = items.filter(
    item => selectedCategory && item.category === selectedCategory
  );

  const CustomItemForm = ({ onAdd, onCancel }: { 
    onAdd: (item: SmorgasbordItem) => void;
    onCancel: () => void;
  }) => {
    const [formData, setFormData] = useState<Omit<SmorgasbordItem, 'id'>>({
      category: selectedCategory || categories[0] || '',
      label: '',
      description: '',
      status: 'maybe',
      intensity: 50,
      notes: '',
      isCustom: true
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      const { name, value } = e.target;
      setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleAdd = () => {
      if (!formData.label || !formData.category) return;
      
      onAdd({
        ...formData,
        id: `custom-${Date.now()}`
      });
    };

    return (
      <div className="bg-gray-800/80 backdrop-blur-sm p-6 rounded-lg">
        <h3 className="text-xl font-semibold mb-4">Add Custom Element</h3>
        <div className="space-y-4">
          <div>
            <label className="block text-sm text-gray-300 mb-1">Category</label>
            <select
              name="category"
              value={formData.category}
              onChange={handleChange}
              className="w-full p-2 bg-gray-700 rounded"
            >
              {categories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
              <option value="New Category">New Category</option>
            </select>
          </div>
          
          {formData.category === 'New Category' && (
            <div>
              <label className="block text-sm text-gray-300 mb-1">New Category Name</label>
              <input
                type="text"
                name="category"
                value={formData.category === 'New Category' ? '' : formData.category}
                onChange={handleChange}
                className="w-full p-2 bg-gray-700 rounded"
                placeholder="Enter category name"
              />
            </div>
          )}
          
          <div>
            <label className="block text-sm text-gray-300 mb-1">Label</label>
            <input
              type="text"
              name="label"
              value={formData.label}
              onChange={handleChange}
              className="w-full p-2 bg-gray-700 rounded"
              placeholder="Enter element name"
            />
          </div>
          
          <div>
            <label className="block text-sm text-gray-300 mb-1">Description</label>
            <textarea
              name="description"
              value={formData.description}
              onChange={handleChange}
              className="w-full p-2 bg-gray-700 rounded"
              placeholder="Enter a description"
              rows={3}
            />
          </div>
          
          <div className="flex justify-end gap-3 mt-6">
            <button
              onClick={onCancel}
              className="px-4 py-2 text-gray-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              onClick={handleAdd}
              className="px-4 py-2 bg-pink-500/20 hover:bg-pink-500/30 text-pink-300 border border-pink-500/30 rounded-lg transition-colors"
              disabled={!formData.label || !formData.category || formData.category === 'New Category' && !formData.category}
            >
              Add Item
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm overflow-auto flex items-center justify-center p-4"
        >
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="bg-gray-850 max-w-5xl w-full h-[85vh] rounded-xl overflow-hidden flex flex-col relative"
          >
            <div className="p-6 flex-grow flex flex-col overflow-hidden">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h2 className="text-2xl font-semibold">Relationship Smorgasbord</h2>
                  {isCollaborationMode && collaborationStatus === 'active' && (
                    <p className="text-sm text-gray-400">Collaborating with: {partnerName}</p>
                  )}
                </div>
                <button onClick={onClose} className="text-3xl font-thin leading-8 hover:opacity-70">×</button>
              </div>

              {/* Collaboration UI */}
              <CollaborationPanel />

              <div className="flex-grow flex overflow-hidden">
                {/* Category selection wheel */}
                <div className="relative w-1/2 flex items-center justify-center">
                  <div className="absolute w-[450px] h-[450px] rounded-full border-2 border-gray-600 bg-gray-800/50 backdrop-blur-sm">
                    {/* Render category segments in a circle */}
                    {categories.map((category, index) => {
                      const angleSegment = (2 * Math.PI) / categories.length;
                      const angle = index * angleSegment;
                      const radius = 225; // Half of 450px
                      
                      // Calculate position on the circle
                      const x = radius * Math.cos(angle - Math.PI/2); // -90° offset to start at top
                      const y = radius * Math.sin(angle - Math.PI/2);
                      
                      // Calculate the segment's arc
                      const startAngle = angle - (angleSegment / 2) - Math.PI/2;
                      const endAngle = angle + (angleSegment / 2) - Math.PI/2;
                      
                      // Create an SVG arc path for the segment
                      const largeArcFlag = endAngle - startAngle <= Math.PI ? "0" : "1";
                      const x1 = radius * Math.cos(startAngle);
                      const y1 = radius * Math.sin(startAngle);
                      const x2 = radius * Math.cos(endAngle);
                      const y2 = radius * Math.sin(endAngle);
                      
                      // Convert to the circle's coordinate system (center is 225,225)
                      const cx = 225;
                      const cy = 225;
                      const path = `M ${cx} ${cy} L ${cx + x1} ${cy + y1} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${cx + x2} ${cy + y2} Z`;
                      
                      // Calculate counts for this category
                      const categoryItems = items.filter(item => item.category === category);
                      const matchingCount = categoryItems.filter(item => 
                        item.status === 'yes' && item.partnerStatus === 'yes'
                      ).length;
                      
                      // Determine fill color based on matches (if in collaboration mode)
                      let fillColor = selectedCategory === category ? "rgba(236, 117, 72, 0.4)" : "rgba(100, 90, 80, 0.4)";
                      if (isCollaborationMode && collaborationStatus === 'active') {
                        if (matchingCount > 0) {
                          // More matches = more intense green
                          const intensity = Math.min(0.3 + (matchingCount / categoryItems.length) * 0.7, 0.8);
                          fillColor = selectedCategory === category 
                            ? `rgba(34, 197, 94, ${intensity})` 
                            : `rgba(34, 197, 94, ${intensity * 0.7})`;
                        }
                      }
                      
                      return (
                        <svg key={category} className="absolute inset-0" style={{ overflow: 'visible' }}>
                          <path 
                            d={path} 
                            fill={fillColor}
                            className="cursor-pointer hover:brightness-125 transition-all"
                            onClick={() => setSelectedCategory(category)}
                          />
                          {/* Text position: halfway along the radius, at the segment's angle */}
                          <text
                            x={cx + (radius * 0.65 * Math.cos(angle - Math.PI/2))}
                            y={cy + (radius * 0.65 * Math.sin(angle - Math.PI/2))}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fill="white"
                            fontSize="16"
                            fontWeight={selectedCategory === category ? "bold" : "normal"}
                            className="pointer-events-none"
                          >
                            {category}
                          </text>
                          
                          {/* Indicate number of matching preferences in collaboration mode */}
                          {isCollaborationMode && collaborationStatus === 'active' && matchingCount > 0 && (
                            <text
                              x={cx + (radius * 0.85 * Math.cos(angle - Math.PI/2))}
                              y={cy + (radius * 0.85 * Math.sin(angle - Math.PI/2))}
                              textAnchor="middle"
                              dominantBaseline="middle"
                              fill="#10b981"
                              fontSize="14"
                              fontWeight="bold"
                              className="pointer-events-none"
                            >
                              {matchingCount} match{matchingCount !== 1 ? 'es' : ''}
                            </text>
                          )}
                        </svg>
                      );
                    })}
                    
                    {/* Center circle with selected category */}
                    <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-[150px] h-[150px] rounded-full bg-gray-900 flex items-center justify-center">
                      <div className="text-center">
                        <span className="text-lg font-bold">
                          {selectedCategory || "Select a category"}
                        </span>
                        {selectedCategory && (
                          <div className="text-sm text-gray-400 mt-1">
                            {items.filter(item => item.category === selectedCategory).length} items
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                
                {/* Item plates */}
                <div className="w-1/2 pl-6 overflow-y-auto">
                  <h3 className="text-xl font-medium text-pink-300 mb-4">{selectedCategory}</h3>
                  
                  {showCustomForm ? (
                    <CustomItemForm
                      onAdd={addCustomItem}
                      onCancel={() => setShowCustomForm(false)}
                    />
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-4">
                        {selectedItems.map(item => (
                          <div
                            key={item.id}
                            className={`p-4 rounded-lg transition-all bg-gray-800 hover:bg-gray-700 shadow-md cursor-pointer ${
                              isCollaborationMode && collaborationStatus === 'active' && item.status === 'yes' && item.partnerStatus === 'yes' 
                                ? 'ring-2 ring-green-500 ring-opacity-50' 
                                : ''
                            }`}
                            onClick={() => handleOpenDetails(item)}
                          >
                            <div className="flex justify-between items-start mb-2">
                              <h4 className="font-medium">{item.label}</h4>
                              <div className={`px-3 py-1 rounded-full text-sm ${getStatusColor(item.status)}`}>
                                {item.status}
                              </div>
                            </div>
                            <p className="text-sm text-gray-300 mb-2 line-clamp-2">{item.description}</p>
                            
                            <div className="w-full bg-gray-700 h-2 rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-pink-500"
                                style={{ width: `${item.intensity}%` }}
                              />
                            </div>
                            
                            {isCollaborationMode && collaborationStatus === 'active' && item.partnerStatus && (
                              <div className="flex items-center justify-between mt-3 pt-2 border-t border-gray-700">
                                <span className="text-xs text-gray-400">{partnerName}:</span>
                                <div className={`px-2 py-0.5 rounded-full text-xs ${getStatusColor(item.partnerStatus)}`}>
                                  {item.partnerStatus}
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                      
                      {selectedItems.length === 0 && (
                        <div className="text-center py-8">
                          <p className="text-gray-400">No items in this category</p>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Item details modal */}
              {detailsOpen && selectedItem && (
                <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
                  <div className="bg-gray-800 p-6 rounded-xl max-w-2xl w-full">
                    <div className="flex justify-between mb-4">
                      <h3 className="text-xl font-semibold">{selectedItem.label}</h3>
                      <button onClick={handleCloseDetails} className="text-2xl">×</button>
                    </div>
                    
                    <p className="text-gray-300 mb-4">{selectedItem.description}</p>
                    
                    <div className="mb-4">
                      <label className="block text-sm text-gray-400 mb-1">Status</label>
                      <div className="flex gap-2">
                        {(['yes', 'no', 'maybe', 'future'] as const).map(status => (
                          <button
                            key={status}
                            className={`px-3 py-1 rounded-full ${selectedItem.status === status ? getStatusColor(status) : 'bg-gray-700'}`}
                            onClick={() => {
                              onItemsChange(items.map(i =>
                                i.id === selectedItem.id ? { ...i, status } : i
                              ));
                            }}
                          >
                            {status}
                          </button>
                        ))}
                      </div>
                    </div>
                    
                    <div className="mb-4">
                      <label className="block text-sm text-gray-400 mb-1">Intensity: {selectedItem.intensity}%</label>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={selectedItem.intensity}
                        onChange={(e) => updateIntensity(selectedItem.id, parseInt(e.target.value))}
                        className="w-full"
                      />
                    </div>
                    
                    <div className="mb-6">
                      <label className="block text-sm text-gray-400 mb-1">Notes</label>
                      <textarea
                        placeholder="Add notes..."
                        className="w-full p-3 bg-gray-700 rounded text-sm min-h-[100px]"
                        value={selectedItem.notes}
                        onChange={(e) => {
                          onItemsChange(items.map(i =>
                            i.id === selectedItem.id ? { ...i, notes: e.target.value } : i
                          ));
                        }}
                      />
                    </div>
                    
                    {isCollaborationMode && collaborationStatus === 'active' && (
                      <div className="p-4 bg-gray-900 rounded-lg mb-4">
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-sm font-medium text-gray-400">{partnerName}'s Response:</span>
                          <div className={`px-2 py-1 rounded-full text-xs ${getStatusColor(selectedItem.partnerStatus || 'maybe')}`}>
                            {selectedItem.partnerStatus || 'pending'}
                          </div>
                        </div>
                        
                        {selectedItem.partnerIntensity !== undefined && (
                          <div className="mb-3">
                            <label className="text-xs text-gray-400 block mb-1">Partner's Intensity: {selectedItem.partnerIntensity}%</label>
                            <div className="h-2 bg-gray-700 rounded overflow-hidden">
                              <div 
                                className="h-full bg-pink-500"
                                style={{ width: `${selectedItem.partnerIntensity}%` }}
                              />
                            </div>
                          </div>
                        )}
                        
                        {selectedItem.partnerNotes && (
                          <div>
                            <label className="text-xs text-gray-400 block mb-1">Partner's Notes:</label>
                            <p className="text-sm text-gray-300">{selectedItem.partnerNotes}</p>
                          </div>
                        )}
                      </div>
                    )}
                    
                    <div className="flex justify-end">
                      <button
                        onClick={handleCloseDetails}
                        className="px-4 py-2 bg-pink-500/20 hover:bg-pink-500/30 text-pink-300 border border-pink-500/30 rounded-lg transition-colors"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-6 flex justify-between">
                <button 
                  onClick={() => setShowCustomForm(true)}
                  className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors"
                >
                  Add Custom Element
                </button>
                <div className="flex gap-4">
                  <button 
                    onClick={() => onItemsChange(items.map(item => ({ ...item, status: 'maybe', intensity: 50, notes: '' })))}
                    className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors"
                  >
                    Reset All
                  </button>
                  <button onClick={onClose} className="px-4 py-2 bg-pink-500/20 hover:bg-pink-500/30 text-pink-300 border border-pink-500/30 rounded-lg transition-colors">
                    Close
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}; 