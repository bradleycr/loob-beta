import {
  KEYBOARD_THRESHOLD,
  nextHeightState,
  type HeightState,
} from '../../hooks/useAppHeight';

const base = (visible: number, width = 390): HeightState => ({ width, baseline: visible });

describe('nextHeightState (the one owner of the shell height)', () => {
  it('leaves CSS in charge when nothing has shrunk', () => {
    const r = nextHeightState(base(664), 664, 390);
    expect(r.keyboardOpen).toBe(false);
    expect(r.appHeight).toBeNull();
  });

  it('ignores small shrinkages such as a browser toolbar', () => {
    // A toolbar is well under the keyboard threshold: CSS 100dvh already
    // accounts for it, so JS must not take over.
    const r = nextHeightState(base(774), 774 - KEYBOARD_THRESHOLD, 390);
    expect(r.keyboardOpen).toBe(false);
    expect(r.appHeight).toBeNull();
  });

  it('shrinks the shell to the visible height when a keyboard opens', () => {
    const r = nextHeightState(base(664), 664 - 300, 390);
    expect(r.keyboardOpen).toBe(true);
    expect(r.appHeight).toBe(364);
  });

  it('returns to CSS when the keyboard closes', () => {
    let state = base(664);
    state = nextHeightState(state, 364, 390).state;
    const closed = nextHeightState(state, 664, 390);
    expect(closed.keyboardOpen).toBe(false);
    expect(closed.appHeight).toBeNull();
  });

  it('remembers the tallest height while the toolbar hides', () => {
    // Toolbar hides (taller), then keyboard opens: the baseline is the
    // toolbar-hidden height, so the keyboard is still detected.
    let r = nextHeightState(base(660), 774, 390);
    expect(r.state.baseline).toBe(774);
    r = nextHeightState(r.state, 474, 390);
    expect(r.keyboardOpen).toBe(true);
    expect(r.appHeight).toBe(474);
  });

  it('starts a new baseline when the width changes (rotation)', () => {
    const state: HeightState = { width: 390, baseline: 774 };
    // Landscape: 390x844 phone rotated is 844 wide, ~390 tall.
    const rotated = nextHeightState(state, 330, 844);
    expect(rotated.state).toEqual({ width: 844, baseline: 330 });
    expect(rotated.keyboardOpen).toBe(false);
    expect(rotated.appHeight).toBeNull();
  });

  it('does not treat a rotation straight into a keyboard as a keyboard', () => {
    // After a width change the baseline restarts at the visible height, so the
    // first frame cannot be mistaken for a collapse.
    const state: HeightState = { width: 844, baseline: 774 };
    const r = nextHeightState(state, 330, 390);
    expect(r.keyboardOpen).toBe(false);
    // ...and a keyboard in the new orientation is still caught next frame.
    const k = nextHeightState(r.state, 50, 390);
    expect(k.keyboardOpen).toBe(true);
    expect(k.appHeight).toBe(50);
  });

  it('rounds and clamps fractional or negative heights', () => {
    const r = nextHeightState(base(664), 363.6, 390);
    expect(r.appHeight).toBe(364);
    const z = nextHeightState(base(664), -10, 390);
    expect(z.appHeight).toBe(0);
  });
});
