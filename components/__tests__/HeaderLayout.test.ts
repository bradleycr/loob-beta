import fs from 'fs';
import path from 'path';

/**
 * Layout regressions that jsdom cannot measure (it has no layout engine), so we
 * assert against the stylesheet rules that keep the phone header from overlapping.
 *
 * Bugs these guard:
 *  - On 320–375px phones the 180px-wide centre pill was centred over the NFC and
 *    Profile buttons, hiding them. The fix: the icon groups no longer grow/shrink
 *    and the pill flexes into the remaining space (min-width: 0, max-width: 180px).
 *  - On views reached from the "+" menu (Loobrary, Add entry) neither centre tab
 *    is active; the pill's highlight only faded out (opacity 0) and could still
 *    paint over the labels, so it is now fully hidden.
 */

const headerCss = fs.readFileSync(path.join(__dirname, '..', 'Header.css'), 'utf8');
const chatCss = fs.readFileSync(path.join(__dirname, '..', 'ChatModal.css'), 'utf8');

const ruleBody = (css: string, selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`(?:^|[},])\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm'));
  if (!match) throw new Error(`No rule found for ${selector}`);
  return match[1];
};

const mediaBlock = (css: string, query: string): string => {
  const start = css.indexOf(query);
  if (start === -1) throw new Error(`No media block for ${query}`);
  let depth = 0;
  let opened = false;
  for (let i = start; i < css.length; i++) {
    if (css[i] === '{') {
      depth++;
      opened = true;
    } else if (css[i] === '}') {
      depth--;
      if (opened && depth === 0) return css.slice(start, i + 1);
    }
  }
  throw new Error(`Unterminated media block for ${query}`);
};

describe('Header phone layout (component/Header.css)', () => {
  const mobile = mediaBlock(headerCss, '@media screen and (max-width: 767px)');

  it('lets the centre pill flex into the leftover space instead of sitting at a fixed width', () => {
    const body = ruleBody(mobile, '.mobile-slider-container');
    expect(body).toMatch(/flex:\s*1\s+1/);
    expect(body).toMatch(/min-width:\s*0/);
    expect(body).toMatch(/max-width:\s*180px/);
    // small gutter so the pill never touches the NFC / Profile buttons
    expect(body).toMatch(/margin:\s*0\s+0\.35rem/);
  });

  it('keeps the side icon groups at their natural width on phones', () => {
    const left = ruleBody(mobile, '.mobile-left-icons,\n  .mobile-right-icons');
    expect(left).toMatch(/flex:\s*0\s+0\s+auto/);
  });

  it('shares the pill between the two tab buttons, each at the 44 px tap floor', () => {
    const body = ruleBody(mobile, '.mobile-slider-container .slider-button');
    expect(body).toMatch(/flex:\s*1\s+1\s+0/);
    expect(body).toMatch(/min-width:\s*(2\.75rem|44px)/);
  });

  it('splits the pill into two equal halves: Explore and Chat', () => {
    const pill = ruleBody(headerCss, '.slider-pill');
    expect(pill).toMatch(/width:\s*calc\(\(100%\s*-\s*0\.5rem\)\s*\/\s*2\)/);
    const chat = ruleBody(headerCss, '.slider-pill.active-chat');
    expect(chat).toMatch(/left:\s*calc\(\(100%\s*-\s*0\.5rem\)\s*\/\s*2\s*\+\s*0\.25rem\)/);
    const button = ruleBody(headerCss, '.slider-button');
    expect(button).toMatch(/width:\s*50%/);
    // The three-way pill from the old bar is gone.
    expect(headerCss).not.toContain('active-library');
    expect(pill).not.toMatch(/\/\s*3\)/);
  });

  it('gives the Loobrary tab the same 44 px floor as the other bar buttons', () => {
    const body = ruleBody(headerCss, '.nav-tab');
    expect(body).toMatch(/min-width:\s*(2\.75rem|44px)/);
    expect(body).toMatch(/min-height:\s*(2\.75rem|44px)/);
  });

  it('fully hides the pill on views that are not a centre tab', () => {
    const body = ruleBody(headerCss, '.slider-pill.is-hidden');
    expect(body).toMatch(/opacity:\s*0/);
    expect(body).toMatch(/visibility:\s*hidden/);
    expect(body).toMatch(/animation:\s*none/);
    expect(body).toMatch(/pointer-events:\s*none/);
  });
});

describe('Companion chip layout (components/ChatModal.css)', () => {
  it('truncates a long companion name instead of running under the Change button', () => {
    expect(ruleBody(chatCss, '.chat-redesign .chat-identity-copy')).toMatch(/min-width:\s*0/);
    expect(ruleBody(chatCss, '.chat-redesign .chat-identity-copy')).toMatch(/overflow:\s*hidden/);
    const name = ruleBody(chatCss, '.chat-redesign .chat-identity-name');
    expect(name).toMatch(/text-overflow:\s*ellipsis/);
    expect(name).toMatch(/overflow:\s*hidden/);
    expect(ruleBody(chatCss, '.chat-redesign .chat-identity-eyebrow')).toMatch(
      /text-overflow:\s*ellipsis/
    );
    expect(ruleBody(chatCss, '.chat-redesign .chat-identity-change')).toMatch(
      /flex:\s*0\s+0\s+auto/
    );
  });
});
