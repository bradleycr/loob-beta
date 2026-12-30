import {
  eventDraftLabels,
  eventNeedGlossary,
  normalizeEventDraft,
  parseDraftJson,
} from '../eventDraft';
import { EVENT_NEEDS } from '../motifs';

describe('parseDraftJson', () => {
  it('reads raw JSON', () => {
    expect(parseDraftJson('{"event":{"name":"Birthday"}}')).toEqual({ event: { name: 'Birthday' } });
  });

  it('ignores code fences and chatter around the object', () => {
    const text = 'Sure!\n```json\n{"event":{"name":"Party"}}\n```\nHope that helps.';
    expect(parseDraftJson(text)).toEqual({ event: { name: 'Party' } });
  });

  it('skips a stray brace in prose before the real object', () => {
    const text = 'You wrote {something cute} so here it is: {"event":{"name":"Party"}}';
    expect(parseDraftJson(text)).toEqual({ event: { name: 'Party' } });
  });

  it('ignores braces inside strings', () => {
    const text = '{"event":{"name":"Party {night}","needIds":["catering"]}}';
    expect(parseDraftJson(text)).toEqual({ event: { name: 'Party {night}', needIds: ['catering'] } });
  });

  it('returns null when there is no object or it is broken', () => {
    expect(parseDraftJson('no json here')).toBeNull();
    expect(parseDraftJson('{"event":')).toBeNull();
    expect(parseDraftJson('')).toBeNull();
  });
});

describe('eventNeedGlossary', () => {
  it('lists every real need id', () => {
    const glossary = eventNeedGlossary();
    for (const need of EVENT_NEEDS) {
      expect(glossary).toContain(`${need.id} = ${need.name}`);
    }
  });
});

describe('normalizeEventDraft', () => {
  it('maps model needs onto real EVENT_NEEDS ids and drops unknown ones', () => {
    const draft = normalizeEventDraft({
      event: {
        name: '  Birthday   party ',
        needs: ['speaker-stack', 'photographer', 'laser harp', 'Speaker Stack'],
        confidence: 'high',
      },
    });
    expect(draft).toEqual({
      name: 'Birthday party',
      needIds: ['speaker-stack', 'photographer'],
      customNeeds: [],
      confidence: 'high',
    });
  });

  it('matches need names as well as ids, case-insensitively', () => {
    const draft = normalizeEventDraft({ name: 'Warm up', needIds: ['Main Hall', 'CATERING'] });
    expect(draft?.needIds).toEqual(['main-hall', 'catering']);
  });

  it('keeps custom needs, skipping duplicates of known needs and itself', () => {
    const draft = normalizeEventDraft({
      event: {
        name: 'Birthday',
        needIds: ['speaker-stack'],
        customNeeds: ['birthday cake', 'Speaker Stack', 'BIRTHDAY CAKE', '  ', 'Bouncy castle'],
        confidence: 'low',
      },
    });
    expect(draft?.customNeeds).toEqual(['birthday cake', 'Bouncy castle']);
    expect(draft?.confidence).toBe('low');
  });

  it('returns null when the model found no event', () => {
    expect(normalizeEventDraft({ event: null })).toBeNull();
    expect(normalizeEventDraft({ draft: null })).toBeNull();
    expect(normalizeEventDraft(null)).toBeNull();
    expect(normalizeEventDraft('nope')).toBeNull();
  });

  it('returns null when there is a name but nothing to line up', () => {
    expect(normalizeEventDraft({ event: { name: 'Birthday', needs: ['laser harp'] } })).toBeNull();
    expect(normalizeEventDraft({ event: { name: '   ', needs: ['catering'] } })).toBeNull();
  });

  it('accepts a bare draft with eventName', () => {
    const draft = normalizeEventDraft({ eventName: 'Meetup', needs: ['tables-seating'] });
    expect(draft?.name).toBe('Meetup');
    expect(draft?.needIds).toEqual(['tables-seating']);
  });

  it('caps very long names and need lists', () => {
    const long = 'x'.repeat(200);
    const many = [...EVENT_NEEDS.map((n) => n.id), ...Array.from({ length: 10 }, (_, i) => `extra ${i}`)];
    const draft = normalizeEventDraft({
      event: { name: long, needIds: many, customNeeds: Array.from({ length: 10 }, (_, i) => `thing ${i}`) },
    });
    expect(draft?.name.length).toBe(60);
    expect(draft?.needIds.length).toBeLessThanOrEqual(20);
    expect(draft?.customNeeds.length).toBe(6);
  });
});

describe('eventDraftLabels', () => {
  it('shows known needs by name, then custom needs', () => {
    const draft = normalizeEventDraft({
      event: { name: 'Birthday', needIds: ['speaker-stack', 'dj-decks'], customNeeds: ['birthday cake'] },
    })!;
    expect(eventDraftLabels(draft)).toEqual([
      EVENT_NEEDS.find((n) => n.id === 'speaker-stack')!.name,
      EVENT_NEEDS.find((n) => n.id === 'dj-decks')!.name,
      'birthday cake',
    ]);
  });
});
