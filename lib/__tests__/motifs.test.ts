import { PARTY_MOTIFS, MOTIF_BY_ID, motifCompletion, motifMatchesResource, matchingResources } from '../motifs';

describe('Bespoke Party kit motifs', () => {
  it('ships eight collectible motifs with accessible art paths', () => {
    expect(PARTY_MOTIFS).toHaveLength(8);
    const ids = PARTY_MOTIFS.map((motif) => motif.id);
    expect(new Set(ids).size).toBe(8);
    PARTY_MOTIFS.forEach((motif) => {
      expect(motif.image).toMatch(/^\/motifs\/[a-z-]+\.png$/);
      expect(motif.huntPrompt.length).toBeGreaterThan(40);
      expect(MOTIF_BY_ID[motif.id]).toBe(motif);
    });
  });

  it('counts only unique, known motif ids', () => {
    expect(motifCompletion([])).toBe(0);
    expect(motifCompletion(['speaker-stack', 'speaker-stack'])).toBe(1);
    expect(motifCompletion(['nope', 'microphone'])).toBe(1);
    expect(motifCompletion(PARTY_MOTIFS.map((m) => m.id))).toBe(8);
  });

  it('matches a PA listing to the speaker stack, respecting kind', () => {
    const speaker = MOTIF_BY_ID['speaker-stack'];
    const pa = {
      kind: 'item',
      title: 'PA sound system',
      description: 'Two powered speakers, a mixer and stands.',
      tags: ['sound', 'pa', 'audio'],
    };
    expect(motifMatchesResource(speaker, pa)).toBe(true);
    // A space called "PA room" is not gear, so it must not match a gear motif.
    expect(motifMatchesResource(speaker, { ...pa, kind: 'space' })).toBe(false);
    expect(matchingResources(speaker, [pa])).toHaveLength(1);
  });

  it('matches a studio to the main hall and leaves unrelated motifs alone', () => {
    const studio = {
      kind: 'space',
      title: '60 m² studio with workshop bench',
      description: 'Daylit studio with a heavy workshop bench.',
      tags: ['workshop', 'studio'],
    };
    expect(motifMatchesResource(MOTIF_BY_ID['main-hall'], studio)).toBe(true);
    expect(motifMatchesResource(MOTIF_BY_ID['basement-bar'], studio)).toBe(false);
    expect(motifMatchesResource(MOTIF_BY_ID['singer'], studio)).toBe(false);
  });

  it('only matches talent motifs to skills and services', () => {
    const singer = MOTIF_BY_ID['singer'];
    expect(
      motifMatchesResource(singer, { kind: 'skill', title: 'Vocal warm-up', tags: ['vocal'] })
    ).toBe(true);
    expect(
      motifMatchesResource(singer, { kind: 'item', title: 'Vocal mic', tags: ['microphone'] })
    ).toBe(false);
  });
});
