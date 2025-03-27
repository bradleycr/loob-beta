import React, { useState } from 'react';
import { useGlobalState } from './GlobalStateContext';
import type { GlobalState } from './GlobalStateContext';

interface SendOmiUpdateProps {
  onClose: () => void;
  isOpen: boolean;
}

export const SendOmiUpdate: React.FC<SendOmiUpdateProps> = ({ onClose, isOpen }) => {
  const { user } = useGlobalState() as GlobalState;
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  // Calculate min date for datetime-local input (current time)
  const getMinDateTime = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!message.trim()) {
      setSubmitStatus({
        success: false,
        message: 'Please enter a message for your update'
      });
      return;
    }
    
    try {
      setIsSubmitting(true);
      
      const response = await fetch('/api/omi-send-update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: user.userId,
          title: title.trim() || 'Update from Loob',
          message: message.trim(),
          scheduledTime: scheduledTime ? new Date(scheduledTime).toISOString() : undefined
        }),
      });
      
      const data = await response.json();
      
      if (response.ok) {
        setSubmitStatus({
          success: true,
          message: 'Update sent successfully to your Omi device'
        });
        
        // Reset form after successful submission
        setTitle('');
        setMessage('');
        setScheduledTime('');
        
        // Close modal after 2 seconds if successful
        setTimeout(() => {
          onClose();
          setSubmitStatus(null);
        }, 2000);
      } else {
        setSubmitStatus({
          success: false,
          message: data.error || 'Failed to send update. Please try again.'
        });
      }
    } catch (error) {
      console.error('Error sending update to Omi:', error);
      setSubmitStatus({
        success: false,
        message: 'An unexpected error occurred. Please try again.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 px-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose}></div>
      
      <div className="bg-gray-900 rounded-xl w-full max-w-md p-6 relative z-10 border border-gray-800 shadow-xl">
        <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
          <span className="text-pink-400 text-2xl">📢</span> Send Update to Omi
        </h2>
        
        {!user.omiUid ? (
          <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-lg mb-4">
            <p className="text-yellow-200 text-sm">
              You need to connect your Omi device first. Check the Omi Integration section in your profile.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="title" className="block text-sm font-medium text-gray-300 mb-1">
                Title (Optional)
              </label>
              <input
                type="text"
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Reminder, Update, Announcement"
                className="w-full rounded-lg bg-gray-800 border border-gray-700 px-3 py-2 text-sm focus:ring-pink-500 focus:border-pink-500"
                maxLength={50}
              />
            </div>
            
            <div>
              <label htmlFor="message" className="block text-sm font-medium text-gray-300 mb-1">
                Message*
              </label>
              <textarea
                id="message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Your update message..."
                className="w-full rounded-lg bg-gray-800 border border-gray-700 px-3 py-2 text-sm focus:ring-pink-500 focus:border-pink-500"
                rows={4}
                maxLength={500}
                required
              />
              <p className="text-xs text-gray-500 mt-1">
                {message.length}/500 characters
              </p>
            </div>
            
            <div>
              <label htmlFor="scheduledTime" className="block text-sm font-medium text-gray-300 mb-1">
                Schedule Time (Optional)
              </label>
              <input
                type="datetime-local"
                id="scheduledTime"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                min={getMinDateTime()}
                className="w-full rounded-lg bg-gray-800 border border-gray-700 px-3 py-2 text-sm focus:ring-pink-500 focus:border-pink-500"
              />
              <p className="text-xs text-gray-500 mt-1">
                Leave empty to send immediately
              </p>
            </div>
            
            {submitStatus && (
              <div className={`p-3 rounded-lg ${submitStatus.success ? 'bg-green-500/10 border border-green-500/30 text-green-300' : 'bg-red-500/10 border border-red-500/30 text-red-300'}`}>
                <p className="text-sm">{submitStatus.message}</p>
              </div>
            )}
            
            <div className="flex gap-3 justify-end pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm rounded-lg bg-gray-800 hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !user.omiUid}
                className={`px-4 py-2 text-sm font-medium rounded-lg ${isSubmitting || !user.omiUid ? 'bg-pink-700/50 text-pink-300/50 cursor-not-allowed' : 'bg-pink-700 hover:bg-pink-600 text-white'} focus:outline-none focus:ring-2 focus:ring-pink-500`}
              >
                {isSubmitting ? 'Sending...' : 'Send Update'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}; 