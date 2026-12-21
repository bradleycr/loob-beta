"use client";

import { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useGlobalState } from './GlobalStateContext';

export const AuthDebug = () => {
  const { user, isAuthenticated, isAnonymous, authReady } = useAuth();
  const globalState = useGlobalState();
  const [isVisible, setIsVisible] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  
  // Only show in development
  useEffect(() => {
    setIsVisible(process.env.NODE_ENV === 'development');
  }, []);
  
  if (!isVisible) return null;

  type EntityInfo = { id?: string; name?: string; type?: string };
  const normalizeEntity = (value: unknown): EntityInfo => {
    if (typeof value === 'string') return { id: value, name: value };
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      return {
        id: typeof record.id === 'string' ? record.id : undefined,
        name: typeof record.name === 'string' ? record.name : undefined,
        type: typeof record.type === 'string' ? record.type : undefined,
      };
    }
    return {};
  };

  const connectedLoobricates = (globalState.connectedLoobricates || []).map(normalizeEntity);
  const activeCompanion = globalState.activeCompanion
    ? normalizeEntity(globalState.activeCompanion as unknown)
    : null;
  const discoveredCompanions = (globalState.discoveredCompanions || []).map(normalizeEntity);

  return (
    <div 
      style={{
        position: 'fixed',
        bottom: '10px',
        right: '10px',
        background: 'rgba(0,0,0,0.85)',
        color: 'white',
        padding: '8px',
        borderRadius: '4px',
        fontSize: '12px',
        zIndex: 9999,
        maxWidth: isExpanded ? '400px' : '300px',
        maxHeight: isExpanded ? '80vh' : '200px',
        overflow: 'auto',
        transition: 'all 0.3s ease'
      }}
      onClick={() => setIsExpanded(!isExpanded)}
    >
      <div><strong>Auth State</strong> (click to {isExpanded ? 'collapse' : 'expand'})</div>
      <div>isAuthenticated: {String(isAuthenticated)}</div>
      <div>isAnonymous: {String(isAnonymous)}</div>
      <div>authReady: {String(authReady)}</div>
      <div>userId: {user?.userId || 'none'}</div>
      <div>pseudonym: {user?.pseudonym || 'none'}</div>
      <div>globalStateUserID: {globalState.userId || 'none'}</div>
      <div>globalStateAnon: {String(globalState.isAnonymous)}</div>
      <div>localStorage: {localStorage.getItem('isLoggedIn') === 'true' ? 'true' : 'false'}</div>
      
      {isExpanded && (
        <>
          <div style={{ marginTop: '10px', borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: '6px' }}>
            <strong>Loobricates:</strong> {connectedLoobricates.length}
            {connectedLoobricates.length > 0 && (
              <div style={{ marginLeft: '10px', marginTop: '4px' }}>
                {connectedLoobricates.map((loob, i) => (
                  <div key={loob.id || i} style={{ marginBottom: '2px', fontSize: '11px' }}>
                    - {loob.name || 'Unnamed'} ({loob.type || 'unknown'})
                  </div>
                ))}
              </div>
            )}
          </div>
          
          <div style={{ marginTop: '10px', borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: '6px' }}>
            <strong>Active Companion:</strong> {activeCompanion ? activeCompanion.name || 'Unnamed' : 'None'}
            {activeCompanion && (
              <div style={{ marginLeft: '10px', marginTop: '4px', fontSize: '11px' }}>
                ID: {activeCompanion.id}<br />
                Type: {activeCompanion.type || 'unknown'}
              </div>
            )}
          </div>
          
          <div style={{ marginTop: '10px', borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: '6px' }}>
            <strong>Discovered Companions:</strong> {discoveredCompanions.length}
            {discoveredCompanions.length > 0 && (
              <div style={{ marginLeft: '10px', marginTop: '4px' }}>
                {discoveredCompanions.map((comp, i) => (
                  <div key={comp.id || i} style={{ marginBottom: '2px', fontSize: '11px' }}>
                    - {comp.name || 'Unnamed'}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}; 