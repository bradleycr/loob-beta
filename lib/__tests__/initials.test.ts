import { initialsFor } from '../initials';

describe('initialsFor', () => {
  it('takes the first letters of two words', () => {
    expect(initialsFor('Koma Back Room')).toBe('KB');
    expect(initialsFor('Nord Kiosk')).toBe('NK');
    expect(initialsFor('Walk3 Cafe')).toBe('W');
  });

  it('takes the first two letters of a single word', () => {
    expect(initialsFor('Koma')).toBe('KO');
    expect(initialsFor('W')).toBe('W');
  });

  it('drops to one letter for pairs that read badly', () => {
    expect(initialsFor('West Corner')).toBe('W');
    expect(initialsFor('Sana Studio')).toBe('S');
    expect(initialsFor('South Side')).toBe('S');
    expect(initialsFor('North Space')).toBe('N');
    expect(initialsFor('Haus Halle')).toBe('H');
    expect(initialsFor('K K K')).toBe('K');
    expect(initialsFor('Klub Koma')).toBe('K');
  });

  it('keeps FH and FB as they are', () => {
    expect(initialsFor('Friedrichshain Hall')).toBe('FH');
    expect(initialsFor('Fritz Bau')).toBe('FB');
  });

  it('falls back to a single L for an empty name', () => {
    expect(initialsFor('')).toBe('L');
  });
});
