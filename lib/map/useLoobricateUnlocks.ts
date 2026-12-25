'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  addLocalUnlock,
  fetchServerUnlocks,
  readLocalUnlocks,
  saveServerUnlock,
  writeLocalUnlocks,
} from './unlocks';

/**
 * Unlocked Loobricate landmark ids for the Map.
 *
 * - Guests: localStorage only, survives reload and sign-out.
 * - Signed in: localStorage is written first (so sign-out keeps the unlock),
 *   then the id is saved to the account so it follows the person.
 * - On load, a signed-in account's server list is merged in.
 */
export function useLoobricateUnlocks(isSignedIn: boolean) {
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    const local = readLocalUnlocks();
    setIds(local);
    if (!isSignedIn) return;
    void fetchServerUnlocks().then((remote) => {
      if (cancelled) return;
      const merged = writeLocalUnlocks([...local, ...remote]);
      setIds(merged);
      // Push device-only unlocks up to the account so they are not lost.
      for (const id of merged) {
        if (!remote.includes(id)) void saveServerUnlock(id);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isSignedIn]);

  const unlock = useCallback(
    async (id: string): Promise<boolean> => {
      const trimmed = String(id || '').trim();
      if (!trimmed) return false;
      const local = addLocalUnlock(trimmed);
      setIds(local);
      if (isSignedIn) {
        const remote = await saveServerUnlock(trimmed);
        if (remote.length) setIds(writeLocalUnlocks([...readLocalUnlocks(), ...remote]));
      }
      return true;
    },
    [isSignedIn]
  );

  return { unlockedIds: ids, unlocked: new Set(ids), unlock };
}
