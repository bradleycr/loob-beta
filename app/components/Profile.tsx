'use client';

import React, { useEffect, useState } from 'react';
import { useGlobalState } from '../../components/GlobalStateContext';
import type { ViewType } from '../../components/HomePage';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { LoadingState } from '../../components/LoadingState';
import styles from './Profile.module.css';

interface Entry {
  id: string;
  title: string;
  description: string;
  offeringType: string;
  createdAt: string;
  status: string;
  createdBy: string;
  creatorPseudonym: string;
}

interface ProfileProps {
  toggleView: (view: ViewType) => void;
  setActiveLoobricate: (loobricate: any | null) => void;
}

export const Profile: React.FC<ProfileProps> = ({ toggleView, setActiveLoobricate }) => {
  const { user, setUser } = useGlobalState();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('all');

  useEffect(() => {
    const fetchEntries = async () => {
      try {
        setLoading(true);
        const response = await fetch('/api/entries');
        if (!response.ok) throw new Error('Failed to fetch entries');
        const data = await response.json();
        setEntries(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load entries');
      } finally {
        setLoading(false);
      }
    };

    fetchEntries();
  }, []);

  const handleLoobricateClick = async (entryId: string) => {
    try {
      const credentials = localStorage.getItem('credentials');
      if (!credentials) {
        throw new Error('Missing credentials');
      }

      const response = await fetch(`/api/entries/${entryId}/loobricate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${credentials}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to loobricate entry');
      }

      // Update the entry status locally
      setEntries(prevEntries =>
        prevEntries.map(entry =>
          entry.id === entryId
            ? { ...entry, status: 'loobricated' }
            : entry
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to loobricate entry');
    }
  };

  const filteredEntries = entries.filter(entry => {
    if (activeTab === 'all') return true;
    return entry.offeringType === activeTab;
  });

  if (!user) {
    return (
      <div className={styles.profileError}>
        <h2>Please log in to view your profile</h2>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className={styles.profileContainer}>
        <header className={styles.profileHeader}>
          <h1 className={styles.gradientTitle}>{user.pseudonym}'s Profile</h1>
          <p className={styles.userInfo}>{user.isAnonymous ? 'Exploring as guest' : 'Loobricating the world 🌍'}</p>
        </header>

        <nav className={styles.tabNav}>
          <button
            className={`${styles.tabButton} ${activeTab === 'all' ? styles.active : ''}`}
            onClick={() => setActiveTab('all')}
          >
            All Entries
          </button>
          <button
            className={`${styles.tabButton} ${activeTab === 'venue' ? styles.active : ''}`}
            onClick={() => setActiveTab('venue')}
          >
            Venues
          </button>
          <button
            className={`${styles.tabButton} ${activeTab === 'event' ? styles.active : ''}`}
            onClick={() => setActiveTab('event')}
          >
            Events
          </button>
        </nav>

        {loading ? (
          <LoadingState type="full" message="Loading your entries..." isLoading={loading} />
        ) : error ? (
          <div className={styles.error}>
            <p>{error}</p>
            <button 
              className={styles.retryButton}
              onClick={() => window.location.reload()}
            >
              Retry
            </button>
          </div>
        ) : (
          <div className={styles.entriesGrid}>
            {filteredEntries.map(entry => (
              <div key={entry.id} className={styles.entryCard}>
                <div className={styles.entryHeader}>
                  <h3 className={styles.entryTitle}>{entry.title}</h3>
                  <span className={`${styles.entryType} ${styles[entry.offeringType]}`}>
                    {entry.offeringType}
                  </span>
                </div>
                <p className={styles.entryDescription}>{entry.description}</p>
                <div className={styles.entryFooter}>
                  <span className={styles.entryDate}>
                    {new Date(entry.createdAt).toLocaleDateString()}
                  </span>
                  <button
                    className={`${styles.loobricateButton} ${
                      entry.status === 'loobricated' ? styles.loobricated : ''
                    }`}
                    onClick={() => handleLoobricateClick(entry.id)}
                    disabled={entry.status === 'loobricated'}
                  >
                    {entry.status === 'loobricated' ? 'Loobricated' : 'Loobricate'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
};

export default Profile; 