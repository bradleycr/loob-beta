import {
  MAX_STORED_MESSAGES,
  clearConversation,
  conversationStorageKey,
  describeCompanionSwitch,
  loadConversation,
  saveConversation,
  type StorageLike,
} from '@/lib/companions/conversations';

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

describe('conversation storage', () => {
  it('keeps one thread per companion and per person', () => {
    const storage = memoryStorage();
    saveConversation(storage, 'guest', 'logis', [
      { id: '1', role: 'user', content: 'hi logis' },
      { id: '2', role: 'assistant', content: 'hello' },
    ]);
    saveConversation(storage, 'guest', 'ash', [{ id: '3', role: 'user', content: 'hi ash' }]);

    expect(conversationStorageKey('guest', 'logis')).toBe('loob:conversation:guest:logis');
    expect(loadConversation(storage, 'guest', 'logis')).toEqual([
      { id: '1', role: 'user', content: 'hi logis' },
      { id: '2', role: 'assistant', content: 'hello' },
    ]);
    expect(loadConversation(storage, 'guest', 'ash')).toEqual([{ id: '3', role: 'user', content: 'hi ash' }]);
    expect(loadConversation(storage, 'user-1', 'logis')).toEqual([]);
  });

  it('drops system rows and malformed entries, and caps the thread', () => {
    const storage = memoryStorage();
    const many = Array.from({ length: MAX_STORED_MESSAGES + 5 }, (_, i) => ({
      id: `m${i}`,
      role: i === 0 ? 'system' : 'user',
      content: `msg ${i}`,
    }));
    saveConversation(storage, 'u1', 'harmoni', [...many, { id: 'bad', role: 'user', content: 42 }, null]);
    const loaded = loadConversation(storage, 'u1', 'harmoni');
    expect(loaded).toHaveLength(MAX_STORED_MESSAGES);
    expect(loaded.every((m) => m.role !== 'system')).toBe(true);
    expect(loaded[loaded.length - 1].content).toBe(`msg ${MAX_STORED_MESSAGES + 4}`);
  });

  it('treats corrupt JSON as an empty thread', () => {
    const storage = memoryStorage();
    storage.setItem(conversationStorageKey('guest', 'logis'), '{not json');
    expect(loadConversation(storage, 'guest', 'logis')).toEqual([]);
  });

  it('clearConversation only removes that companion', () => {
    const storage = memoryStorage();
    saveConversation(storage, 'u1', 'logis', [{ id: '1', role: 'user', content: 'a' }]);
    saveConversation(storage, 'u1', 'ash', [{ id: '2', role: 'user', content: 'b' }]);
    clearConversation(storage, 'u1', 'logis');
    expect(loadConversation(storage, 'u1', 'logis')).toEqual([]);
    expect(loadConversation(storage, 'u1', 'ash')).toHaveLength(1);
  });

  it('works without storage', () => {
    expect(loadConversation(null, 'guest', 'logis')).toEqual([]);
    expect(saveConversation(null, 'guest', 'logis', [{ id: '1', role: 'user', content: 'a' }])).toBe(false);
    expect(() => clearConversation(null, 'guest', 'logis')).not.toThrow();
  });
});

describe('describeCompanionSwitch', () => {
  it('says the old conversation is saved and starts fresh when there is no history', () => {
    const notice = describeCompanionSwitch({ fromName: 'Logis', toName: 'Ash', restoredHistory: false });
    expect(notice.headline).toBe('Now walking with Ash');
    expect(notice.detail).toContain('conversation with Logis is saved');
    expect(notice.detail).toContain('Ash is starting fresh');
  });

  it('says the earlier chat is restored when the companion has history', () => {
    const notice = describeCompanionSwitch({ fromName: 'Logis', toName: 'Ash', restoredHistory: true });
    expect(notice.detail).toContain('Picking up your earlier chat with Ash');
    expect(notice.detail).toContain('Logis is saved');
  });
});
