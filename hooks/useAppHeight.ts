'use client';

import { useEffect } from 'react';

/**
 * The one owner of the app shell's visible height.
 *
 * The shell's height comes from CSS: `--app-height` defaults to `100dvh`
 * (`100vh` where dvh is missing), which on phones is the area the browser
 * actually shows - the toolbar is already taken out. Nothing in JS competes
 * with that, and no code hard-codes a toolbar height.
 *
 * The on-screen keyboard is the one thing `100dvh` cannot see (iOS Safari and
 * browsers that overlay the keyboard do not resize the layout viewport). So
 * when the visible height collapses well below the height this orientation can
 * offer, we shrink the shell to the visible height - and only then - and flag
 * `body.keyboard-open` so the bottom navigation steps aside. When the keyboard
 * closes the inline value is removed and CSS is in charge again.
 */

/** Smaller than any phone keyboard, larger than any browser toolbar. */
export const KEYBOARD_THRESHOLD = 140;

export interface HeightState {
  /** Width the baseline was measured at; a rotation starts a new baseline. */
  width: number;
  /** Tallest visible height seen since the last rotation ("toolbar hidden"). */
  baseline: number;
}

export interface HeightUpdate {
  state: HeightState;
  /** True only when the visible height shrank by more than a keyboard's worth. */
  keyboardOpen: boolean;
  /** Inline `--app-height` in px while the keyboard is open, else null. */
  appHeight: number | null;
}

/**
 * Pure state transition for the shell height. Exported for tests.
 *
 * `visible` is the height the user can actually see (`visualViewport.height`).
 */
export function nextHeightState(
  state: HeightState,
  visible: number,
  width: number
): HeightUpdate {
  const height = Math.max(0, Math.round(visible));

  let baseline = state.baseline;
  if (width !== state.width) {
    baseline = height;
  } else if (height > baseline) {
    baseline = height;
  }

  const keyboardOpen = baseline - height > KEYBOARD_THRESHOLD;
  return {
    state: { width, baseline },
    keyboardOpen,
    appHeight: keyboardOpen ? height : null,
  };
}

/** Visual viewport height, falling back to the layout viewport. */
export function measureVisibleHeight(): number {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  return Math.round(vv ? vv.height : window.innerHeight);
}

/**
 * Whether this device can show a software keyboard. Desktop pointers cannot,
 * so a desktop window that is resized shorter is never treated as a keyboard.
 */
export function deviceCanShowKeyboard(): boolean {
  if (typeof window === 'undefined') return false;
  const touch = (navigator.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in window;
  const coarse =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  return touch || coarse;
}

export function useAppHeight(): void {
  useEffect(() => {
    if (!deviceCanShowKeyboard()) return;

    const root = document.documentElement;
    let state: HeightState = {
      width: window.innerWidth,
      baseline: measureVisibleHeight(),
    };

    const apply = () => {
      const update = nextHeightState(
        state,
        measureVisibleHeight(),
        window.innerWidth
      );
      state = update.state;

      if (update.appHeight === null) {
        root.style.removeProperty('--app-height');
      } else {
        root.style.setProperty('--app-height', `${update.appHeight}px`);
      }
      document.body.classList.toggle('keyboard-open', update.keyboardOpen);
    };

    apply();

    const vv = window.visualViewport;
    window.addEventListener('resize', apply);
    window.addEventListener('orientationchange', apply);
    vv?.addEventListener('resize', apply);
    vv?.addEventListener('scroll', apply);

    return () => {
      window.removeEventListener('resize', apply);
      window.removeEventListener('orientationchange', apply);
      vv?.removeEventListener('resize', apply);
      vv?.removeEventListener('scroll', apply);
      root.style.removeProperty('--app-height');
      document.body.classList.remove('keyboard-open');
    };
  }, []);
}
