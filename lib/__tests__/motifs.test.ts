import fs from 'fs';
import path from 'path';
import {
  EVENT_NEEDS,
  NEED_BY_ID,
  needMatchesResource,
  matchingResources,
  buildHostPrompt,
} from '../motifs';

describe('Bespoke host-an-event needs', () => {
  it('ships fifteen needs with accessible pixel art files on disk', () => {
    expect(EVENT_NEEDS).toHaveLength(15);
    const ids = EVENT_NEEDS.map((need) => need.id);
    expect(new Set(ids).size).toBe(15);
    EVENT_NEEDS.forEach((need) => {
      expect(need.image).toMatch(/^\/motifs\/[a-z-]+\.png$/);
      expect(need.blurb.length).toBeGreaterThan(20);
      expect(NEED_BY_ID[need.id]).toBe(need);
      const file = path.join(process.cwd(), 'public', need.image);
      expect(fs.existsSync(file)).toBe(true);
      expect(fs.statSync(file).size).toBeGreaterThan(500);
    });
  });

  it('covers the core event categories the host brief asked for', () => {
    const names = EVENT_NEEDS.map((need) => need.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'Main hall',
        'Catering',
        'Speaker stack',
        'Party lights',
        'Volunteers',
        'First aid',
      ])
    );
    expect(new Set(EVENT_NEEDS.map((need) => need.kind))).toEqual(
      new Set(['Space', 'Gear', 'Talent', 'Food & drink', 'Crew'])
    );
  });

  it('matches a PA listing to the speaker stack, respecting kind', () => {
    const speaker = NEED_BY_ID['speaker-stack'];
    const pa = {
      kind: 'item',
      title: 'PA sound system',
      description: 'Two powered speakers, a mixer and stands.',
      tags: ['sound', 'pa', 'audio'],
    };
    expect(needMatchesResource(speaker, pa)).toBe(true);
    // A space called "PA room" is not gear, so it must not match a gear need.
    expect(needMatchesResource(speaker, { ...pa, kind: 'space' })).toBe(false);
    expect(matchingResources(speaker, [pa])).toHaveLength(1);
  });

  it('matches a studio to the main hall and leaves unrelated needs alone', () => {
    const studio = {
      kind: 'space',
      title: '60 m² studio with workshop bench',
      description: 'Daylit studio with a heavy workshop bench.',
      tags: ['workshop', 'studio'],
    };
    expect(needMatchesResource(NEED_BY_ID['main-hall'], studio)).toBe(true);
    expect(needMatchesResource(NEED_BY_ID['basement-bar'], studio)).toBe(false);
    expect(needMatchesResource(NEED_BY_ID['singer'], studio)).toBe(false);
  });

  it('matches a caterer to catering and only talent to skills/services', () => {
    const caterer = {
      kind: 'service',
      title: 'Neighbourhood supper club',
      description: 'Family-style catering for 40 people.',
      tags: ['catering', 'food'],
    };
    expect(needMatchesResource(NEED_BY_ID['catering'], caterer)).toBe(true);
    expect(needMatchesResource(NEED_BY_ID['singer'], caterer)).toBe(false);

    const singer = NEED_BY_ID['singer'];
    expect(
      needMatchesResource(singer, { kind: 'skill', title: 'Vocal warm-up', tags: ['vocal'] })
    ).toBe(true);
    expect(
      needMatchesResource(singer, { kind: 'item', title: 'Vocal mic', tags: ['microphone'] })
    ).toBe(false);
  });

  it('builds a full producer prompt with shelf facts, negotiation, trust gates and batching', () => {
    const prompt = buildHostPrompt({
      name: '  Midsummer courtyard party  ',
      needIds: ['main-hall', 'catering', 'speaker-stack', 'first-aid', 'not-a-real-need', 'main-hall'],
      customNeeds: ['Cloakroom', ' cloakroom ', '  Cake  '],
      companionName: 'Logis',
      shelfResources: [
        { kind: 'space', title: 'Garden studio', ownerName: 'Mira', tags: ['venue'] },
        { kind: 'service', title: 'Sunday suppers', tags: ['catering'] },
        { kind: 'item', title: 'PA sound system', ownerName: 'Mira', tags: ['speaker'] },
      ],
    });

    expect(prompt).toContain('Logis, I\'m hosting an event called "Midsummer courtyard party".');
    expect(prompt).toContain('Main hall (Space)');
    expect(prompt).toContain('Catering (Food & drink)');
    expect(prompt).toContain('Speaker stack (Gear)');
    expect(prompt).not.toContain('not-a-real-need');
    expect(prompt).toContain('Cloakroom (added by me)');
    expect(prompt).toContain('Cake (added by me)');
    expect(prompt.match(/cloakroom \(added by me\)/gi)).toHaveLength(1);

    // Shelf grounding.
    expect(prompt).toContain('Loobrary shelf right now:');
    expect(prompt).toContain('Garden studio (Mira)');
    expect(prompt).toContain('Sunday suppers');
    expect(prompt).toContain('PA sound system (Mira)');
    expect(prompt).toContain('- Speaker stack: PA sound system (Mira)');
    expect(prompt).toContain('- First aid: nothing listed yet');

    // Agent negotiation, whole-event fit, trust gates, batched updates, green light.
    expect(prompt).toMatch(/negotiate back and forth/i);
    expect(prompt).toMatch(/work together as one event/i);
    expect(prompt).toMatch(/geofence/i);
    expect(prompt).toMatch(/Loobricate/i);
    expect(prompt).toMatch(/Batch your work/i);
    expect(prompt).toMatch(/green light/i);
    expect(prompt).toMatch(/one batched email\/notification/i);
  });

  it('falls back cleanly when optional details are missing', () => {
    const prompt = buildHostPrompt({
      name: '   ',
      needIds: [],
      shelfResources: [],
    });
    expect(prompt).toContain('I\'m hosting an event called "my event".');
    expect(prompt).toContain('What I need: help shaping the plan.');
    expect(prompt).toContain('Loobrary shelf right now:');
    expect(prompt).toContain('- Nothing selected yet.');
    expect(prompt).toMatch(/green light/i);
  });
});
