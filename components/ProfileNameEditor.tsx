'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useGlobalState } from './GlobalStateContext';
import './ProfileNameEditor.css';

/**
 * Name and email live on the Profile page, next to the avatar they belong with.
 * Settings stays for app-level controls (connections, integrations, session).
 */
export default function ProfileNameEditor() {
  const { pseudonym, email, isAnonymous, setUserState } = useGlobalState();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(pseudonym || '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) setDraft(pseudonym || '');
  }, [pseudonym, editing]);

  useEffect(() => {
    if (editing) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(id);
    }
  }, [editing]);

  if (isAnonymous) return null;

  const startEditing = () => {
    setDraft(pseudonym || '');
    setMessage(null);
    setError(null);
    setEditing(true);
  };

  const cancel = () => {
    setEditing(false);
    setDraft(pseudonym || '');
    setError(null);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    setMessage(null);
    setError(null);
    if (!trimmed) {
      setError('Enter a display name first.');
      return;
    }
    if (trimmed.length > 32) {
      setError('Keep your name to 32 characters or fewer.');
      return;
    }
    if (trimmed === pseudonym) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      const response = await fetch('/api/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: trimmed }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || 'Could not update your name.');
      setUserState({ pseudonym: data?.user?.pseudonym || trimmed });
      setEditing(false);
      setMessage('Name saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update your name.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="profile-name-editor">
      {editing ? (
        <form className="profile-name-form" onSubmit={save}>
          <input
            ref={inputRef}
            type="text"
            className="profile-name-input"
            aria-label="Display name"
            value={draft}
            maxLength={32}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="What should companions call you?"
            disabled={saving}
          />
          <div className="profile-name-actions">
            <button type="submit" className="profile-name-save" disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </button>
            <button type="button" className="profile-name-cancel" onClick={cancel} disabled={saving}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="profile-name-line">
          {email ? <span className="profile-email">{email}</span> : null}
          <button type="button" className="profile-name-edit" onClick={startEditing}>
            Edit name
          </button>
        </div>
      )}
      {error ? (
        <p className="profile-name-message is-error" role="alert">{error}</p>
      ) : message ? (
        <p className="profile-name-message is-ok" role="status">{message}</p>
      ) : null}
    </div>
  );
}
