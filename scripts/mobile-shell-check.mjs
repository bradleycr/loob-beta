#!/usr/bin/env node
/**
 * Mobile shell check — keeps the chat composer, Send, mic and the bottom
 * navigation bar ABOVE the phone browser's own bottom toolbar and the
 * on-screen keyboard, on every shell view.
 *
 * Why this exists: desktop Chromium at 375 px has no browser toolbar, so
 * `100vh` equals the visible height and the bug (the chat bar sitting behind
 * the toolbar) is invisible. This check imitates a real phone:
 *
 *   1. The Playwright viewport is the VISIBLE area (e.g. 375x660).
 *   2. Every stylesheet the app serves is rewritten so that
 *        - `100vh` (and `1vh`) becomes `calc(100dvh + 114px)` — the "large
 *          viewport" a phone reports while its toolbar is showing;
 *        - `env(safe-area-inset-bottom)` becomes `34px` — a home indicator.
 *      `100dvh` / `100svh` are left alone: on a phone those are the visible
 *      height, exactly as they are here.
 *   3. `window.visualViewport.height` can be shrunk to imitate the keyboard.
 *
 * So any CSS that sizes the shell with `100vh` now overflows the visible
 * area by 114 px and the assertions below fail — the same failure Bradley saw
 * on his phone.
 *
 * Usage:
 *   npm run check:mobile-shell                      # against http://localhost:3173
 *   node scripts/mobile-shell-check.mjs --base http://localhost:3173 --out ./mobile-shell-out
 *   node scripts/mobile-shell-check.mjs --browsers chromium --allow-failures
 *
 * Options:
 *   --base <url>            app to test (default http://localhost:3173)
 *   --out <dir>             screenshot + report directory (default ./mobile-shell-out)
 *   --browsers a,b          chromium, webkit or both (default both)
 *   --sizes 375x660,320x540 subset of the phone sizes
 *   --allow-failures        exit 0 even when assertions fail (for "before" runs)
 *   --no-screenshots
 *
 * Needs Playwright with both engines:  npm i -D playwright && npx playwright
 * install chromium webkit. Run the app first with local data, e.g.
 *   RESEND_API_KEY= EMAIL_FROM= LOOB_DB=local BLOB_READ_WRITE_TOKEN= \
 *     npx --no-install next dev -p 3173
 * The script signs in with a throwaway @example.com dev account, so it only
 * ever works against a local dev server (never point --base at production).
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = true;
    else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const BASE = (typeof args.base === 'string' ? args.base : 'http://localhost:3173').replace(/\/$/, '');
const OUT = path.resolve(typeof args.out === 'string' ? args.out : 'mobile-shell-out');
const BROWSERS = (typeof args.browsers === 'string' ? args.browsers : 'chromium,webkit')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const ALL_SIZES = [
  [375, 660],
  [390, 664],
  [360, 640],
  [320, 540],
];
const SIZES = typeof args.sizes === 'string'
  ? args.sizes.split(',').map((s) => s.split('x').map(Number))
  : ALL_SIZES;
const ALLOW_FAILURES = !!args['allow-failures'];
// The map needs WebGL. Headless Chromium ships with software WebGL switched off
// since Chromium 137, so the map throws and the app error boundary takes over.
// This only turns WebGL back on; it does not skip or relax any check.
const LAUNCH_CHROMIUM = { args: ['--enable-unsafe-swiftshader'] };
const SCREENSHOTS = !args['no-screenshots'];
const TEST_EMAIL = typeof args.email === 'string' ? args.email : 'mobile-shell-check@example.com';
const DESKTOP = [1280, 800];

/** Toolbar height a phone browser hides the page behind; only used to *create* the bug. */
const TOOLBAR = 114;
/** Imitated home-indicator inset. */
const SAFE_BOTTOM = 34;
const KEYBOARD = 300;

if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(BASE)) {
  console.error('Refusing to run: --base must be a local dev server (throwaway dev sign-in).');
  process.exit(2);
}

function loadPlaywright() {
  const candidates = [process.env.PLAYWRIGHT_MODULE, 'playwright'].filter(Boolean);
  for (const c of candidates) {
    try {
      return require(c);
    } catch {
      /* try next */
    }
  }
  console.error(
    'Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium webkit'
  );
  process.exit(2);
}
const { chromium, webkit } = loadPlaywright();

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------
const results = [];
let currentScope = '';
function scope(label) {
  currentScope = label;
}
function check(name, ok, detail) {
  results.push({ scope: currentScope, name, ok: !!ok, detail: detail === undefined ? '' : detail });
  return !!ok;
}

// ---------------------------------------------------------------------------
// CSS rewrite: make the served CSS behave like a phone browser with a toolbar
// ---------------------------------------------------------------------------
function rewriteCss(css, toolbar) {
  return css
    .replace(/env\(\s*safe-area-inset-bottom[^)]*\)/g, `${SAFE_BOTTOM}px`)
    .replace(/env\(\s*safe-area-inset-top[^)]*\)/g, '0px')
    .replace(/(^|[^\w.-])100vh\b/g, (_m, p1) => `${p1}calc(100dvh + ${toolbar}px)`)
    .replace(/(^|[^\w.-])1vh\b/g, (_m, p1) => `${p1}calc(1dvh + ${(toolbar / 100).toFixed(2)}px)`);
}

// ---------------------------------------------------------------------------
// Page-side audit helpers (installed into the page)
// ---------------------------------------------------------------------------
function installAuditHelpers() {
  const round = (n) => Math.round(n * 10) / 10;
  const rectOf = (el) => {
    const b = el.getBoundingClientRect();
    return {
      top: round(b.top),
      bottom: round(b.bottom),
      left: round(b.left),
      right: round(b.right),
      width: round(b.width),
      height: round(b.height),
    };
  };
  const hitAt = (el) => {
    const b = el.getBoundingClientRect();
    if (b.width < 1 || b.height < 1) return 'zero-size';
    const x = Math.min(window.innerWidth - 1, Math.max(1, b.left + b.width / 2));
    const y = Math.min(window.innerHeight - 1, Math.max(1, b.top + b.height / 2));
    const top = document.elementFromPoint(x, y);
    if (!top) return 'nothing';
    if (top === el || el.contains(top)) return 'self';
    if (top.contains(el)) return `ancestor:${top.tagName.toLowerCase()}.${String(top.className || '').split(' ')[0]}`;
    return `other:${top.tagName.toLowerCase()}.${String(top.className || '').split(' ')[0]}`;
  };
  window.__audit = {
    info(selector) {
      const el = document.querySelector(selector);
      if (!el) return null;
      const cs = getComputedStyle(el);
      return {
        selector,
        rect: rectOf(el),
        hit: hitAt(el),
        display: cs.display,
        visibility: cs.visibility,
        opacity: cs.opacity,
        fontSize: cs.fontSize,
        overflowY: cs.overflowY,
        scrolledToBottom: Math.abs(el.scrollHeight - el.clientHeight - el.scrollTop) <= 2,
        scrollTop: round(el.scrollTop),
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        rectInViewport: cs.display !== 'none' && cs.visibility !== 'hidden',
      };
    },
    all(selector) {
      return Array.from(document.querySelectorAll(selector))
        .filter((el) => {
          const cs = getComputedStyle(el);
          const b = el.getBoundingClientRect();
          return cs.display !== 'none' && cs.visibility !== 'hidden' && b.width > 0 && b.height > 0;
        })
        .map((el) => {
          const cs = getComputedStyle(el);
          return {
            selector: selector,
            label: (el.getAttribute('aria-label') || el.getAttribute('data-testid') || (el.innerText || '').trim() || el.className || '').toString().slice(0, 40),
            rect: rectOf(el),
            hit: hitAt(el),
            fontSize: cs.fontSize,
            tag: el.tagName.toLowerCase(),
          };
        });
    },
    metrics() {
      return {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        docScrollHeight: document.documentElement.scrollHeight,
        bodyScrollHeight: document.body.scrollHeight,
        scrollY: window.scrollY,
        vvHeight: window.visualViewport ? window.visualViewport.height : null,
        view: document.body.getAttribute('data-current-view'),
        keyboardOpen: document.body.classList.contains('keyboard-open'),
        appHeightVar: getComputedStyle(document.documentElement).getPropertyValue('--app-height').trim(),
        shellHeight: (() => {
          const shell = document.querySelector('.app-container');
          return shell ? round(shell.getBoundingClientRect().height) : 0;
        })(),
      };
    },
    keyboard(open) {
      if (!window.__kb) return false;
      if (open) window.__kb.open();
      else window.__kb.close();
      return true;
    },
    scrollToBottom(selector) {
      const el = document.querySelector(selector);
      if (!el) return false;
      el.scrollTop = el.scrollHeight;
      return true;
    },
  };
}

function installKeyboardEmulation() {
  // Imitates the iOS/Android on-screen keyboard: only visualViewport.height
  // shrinks; the layout viewport (innerHeight, dvh) stays as it is.
  const vv = window.visualViewport;
  if (!vv) return;
  const base = vv.height;
  let fake = null;
  try {
    Object.defineProperty(vv, 'height', {
      configurable: true,
      get: () => (fake === null ? base : fake),
    });
  } catch {
    return;
  }
  window.__kb = {
    keyboardHeight: 0,
    open() {
      const kb = Math.round(window.innerHeight * 0.45);
      this.keyboardHeight = kb;
      fake = Math.max(120, window.innerHeight - kb);
      vv.dispatchEvent(new Event('resize'));
      window.dispatchEvent(new Event('resize'));
    },
    close() {
      fake = null;
      vv.dispatchEvent(new Event('resize'));
      window.dispatchEvent(new Event('resize'));
    },
  };
}

// ---------------------------------------------------------------------------
// Assertion helpers (Node side)
// ---------------------------------------------------------------------------
function insideViewport(rect, metrics, slack = 0.5) {
  return (
    rect.top >= -slack &&
    rect.left >= -slack &&
    rect.right <= metrics.innerWidth + slack &&
    rect.bottom <= metrics.innerHeight + slack
  );
}

/**
 * A control the user must be able to see and tap: fully inside the visible
 * area, at least 44 px in both directions, and the top element at its centre.
 */
function checkControl(label, item, metrics, opts = {}) {
  const minSize = opts.minSize ?? 44;
  if (!item) {
    const v = check(`${label}: present`, false, 'not found');
    return v;
  }
  const r = item.rect;
  const problems = [];
  if (r.height + 0.01 < minSize) problems.push(`height ${r.height} < ${minSize}`);
  if (r.width + 0.01 < minSize) problems.push(`width ${r.width} < ${minSize}`);
  if (r.top < -0.5) problems.push(`top ${r.top} < 0`);
  if (r.bottom > metrics.innerHeight + 0.5) problems.push(`bottom ${r.bottom} > innerHeight ${metrics.innerHeight}`);
  if (r.left < -0.5) problems.push(`left ${r.left} < 0`);
  if (r.right > metrics.innerWidth + 0.5) problems.push(`right ${r.right} > innerWidth ${metrics.innerWidth}`);
  if (item.hit !== 'self') problems.push(`not the top element at its centre (${item.hit})`);
  if (opts.minFontSize) {
    const fs = parseFloat(item.fontSize);
    if (!(fs >= opts.minFontSize)) problems.push(`font-size ${item.fontSize} < ${opts.minFontSize}px`);
  }
  return check(
    `${label} visible, tappable, ≥${minSize}px`,
    problems.length === 0,
    problems.length ? problems.join('; ') : `rect ${JSON.stringify(r)}`
  );
}

function overlap(a, b) {
  return !(
    a.right <= b.left + 0.5 ||
    b.right <= a.left + 0.5 ||
    a.bottom <= b.top + 0.5 ||
    b.bottom <= a.top + 0.5
  );
}

// ---------------------------------------------------------------------------
// Driving the app
// ---------------------------------------------------------------------------
const SEL = {
  nav: '.header-container button[aria-label]',
  // The two-two-two bar, in on-screen order: Loobrary and + on the left,
  // Explore and Chat in the middle pill, Profile and Settings on the right.
  navItems: [
    '.header-container button[aria-label="Loobrary"]',
    '.header-container button[aria-label="Add menu"]',
    '.header-container button[aria-label="Explore the map"]',
    '.header-container button[aria-label="Chat"]',
    '.header-container button[aria-label="Profile"]',
    '.header-container button[aria-label="Settings"]',
  ],
  barOrder: ['Loobrary', 'Add menu', 'Explore the map', 'Chat', 'Profile', 'Settings'],
  pill: '.header-container .slider-pill',
  pillGroup: '.header-container .slider-container',
  chat: '.chat-modal-container',
  scrollArea: '.chat-scroll-area',
  input: '.chat-composer-input',
  send: '.chat-send-btn',
  mic: '[data-testid="chat-mic-btn"]',
  dock: '.chat-composer-dock',
  chatHeader: '.chat-shell-header',
  appContent: '.app-content',
  appHeader: '.header-container',
  messages: '.chat-thread .chat-turn',
};

async function settle(page, ms = 500) {
  await page.waitForTimeout(ms);
}

async function createPage(browser, width, height, toolbar, opts = {}) {
  const isMobile = opts.mobile !== false;
  const ua = isMobile ? IPHONE_UA : undefined;
  const context = await browser.newContext({
    ...(ua ? { userAgent: ua } : {}),
    ...(opts.authFile && fs.existsSync(opts.authFile) ? { storageState: opts.authFile } : {}),
    viewport: { width, height },
    screen: { width, height },
    deviceScaleFactor: isMobile ? 2 : 1,
    isMobile,
    hasTouch: isMobile,
    javaScriptEnabled: true,
  });
  await context.addInitScript(installKeyboardEmulation);
  await context.addInitScript(installAuditHelpers);
  await context.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    if (/service-worker|\/sw\.js/.test(url)) return route.abort();
    if (req.resourceType() === 'stylesheet' || /\.css(\?|$)/.test(url)) {
      try {
        const res = await route.fetch();
        const body = await res.text();
        await route.fulfill({
          response: res,
          body: rewriteCss(body, toolbar),
          headers: { ...res.headers(), 'content-type': 'text/css; charset=utf-8' },
        });
      } catch {
        await route.abort();
      }
      return;
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  return { context, page };
}

async function signIn(page, authFile) {
  const save = async () => {
    if (!authFile) return;
    try { await page.context().storageState({ path: authFile }); } catch { /* best effort */ }
  };
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.app-container, #__next', { timeout: 30000 }).catch(() => {});
  await settle(page, 800);

  // A session saved by an earlier run (or an earlier scenario) skips the
  // magic link: the dev server rate-limits sign-in requests per address.
  const already = await page.evaluate(() =>
    !!document.querySelector('.header-container button[aria-label="Chat"]') &&
    !document.querySelector('[data-testid="starter-picker"]')
  );
  if (already) {
    await save();
    return true;
  }

  // The local dev server returns a devLink instead of sending email. It
  // rate-limits (12 per 15 min), so wait it out when that happens.
  let devLink = null;
  let last = '';
  for (let attempt = 0; attempt < 3 && !devLink; attempt++) {
    const r = await page.evaluate(async (email) => {
      const res = await fetch('/api/auth/magic-link', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const j = await res.json().catch(() => ({}));
      return { status: res.status, retryAfter: res.headers.get('retry-after'), devLink: j && j.devLink ? j.devLink : null, error: j && (j.error || j.code) };
    }, TEST_EMAIL);
    if (r.devLink) { devLink = r.devLink; break; }
    last = JSON.stringify(r);
    const wait = Math.min(180, parseInt(r.retryAfter || '0', 10) || 20) * 1000;
    await settle(page, wait);
  }

  if (!devLink) {
    check('dev sign-in returns a devLink', false, `no devLink in response: ${last}`);
    return false;
  }
  await page.goto(devLink, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-testid="starter-picker"], .header-container, [data-current-view]', { timeout: 30000 }).catch(() => {});
  await settle(page, 800);

  // A brand new account picks its first companion before the shell opens.
  for (let i = 0; i < 60; i++) {
    const phase = await page.evaluate(() => {
      const p = document.querySelector('[data-testid="starter-picker"] [data-phase]');
      return p ? p.getAttribute('data-phase') : 'none';
    });
    if (phase === 'none') break;
    if (phase === 'choose') {
      const b = page.locator('[data-testid="choose-starter-button"]');
      if (await b.count()) await b.first().click().catch(() => {});
    } else if (phase === 'bonding') {
      const b = page.locator('[data-testid="bond-next-button"]');
      if (await b.count()) await b.first().click().catch(() => {});
    } else if (phase === 'bonded') {
      const b = page.locator('[data-testid="enter-village-button"]');
      if (await b.count()) await b.first().click().catch(() => {});
    }
    await settle(page, 400);
  }
  await settle(page, 1000);
  const ok = await page.evaluate(() => !!document.querySelector('.app-container') && !document.querySelector('[data-testid="starter-picker"]'));
  check('signed in with a dev account, shell open', ok, ok ? '' : 'shell or picker still blocking');
  if (ok) await save();
  return ok;
}

async function seedLongThread(page) {
  // A 30-message conversation for the signed-in dev account, written through
  // the app's own history endpoint (no model call, no email).
  const res = await page.evaluate(async () => {
    const companion = 'logis';
    const get = await fetch(`/api/chat/history?companion=${companion}`).then((r) => r.json()).catch(() => ({}));
    const have = Array.isArray(get.messages) ? get.messages.length : 0;
    if (have >= 24) return { have, added: 0 };
    const now = Date.now();
    const filler = 'This is a shell-check message that is long enough to wrap onto a couple of lines on a narrow phone screen. ';
    const messages = [];
    for (let i = have; i < 30; i++) {
      messages.push({
        id: `shellcheck-${i}`,
        role: i % 2 === 0 ? 'user' : 'assistant',
        content: `Message ${i + 1}. ${filler.repeat(1 + (i % 3))}— end of message ${i + 1}.`,
      });
    }
    const post = await fetch('/api/chat/history', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ companion, messages }),
    }).then((r) => r.json()).catch(() => ({}));
    return { have, added: messages.length, total: Array.isArray(post.messages) ? post.messages.length : null };
  });
  const total = res.total ?? res.have ?? 0;
  check('long conversation fixture present (≥24 messages)', total >= 24, JSON.stringify(res));
}

async function clickNav(page, label) {
  const sel = `.header-container button[aria-label="${label}"]`;
  const btn = page.locator(sel).first();
  await btn.waitFor({ state: 'visible', timeout: 20000 });
  await btn.click();
}

async function openChat(page) {
  await clickNav(page, 'Chat');
  await page.waitForSelector(SEL.chat, { timeout: 20000 });
  await settle(page, 900);
}

async function goChatFresh(page, opts = {}) {
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.header-container', { timeout: 30000 });
  await settle(page, 900);
  if (opts.chat !== false) await openChat(page);
}

// ---------------------------------------------------------------------------
// The bar itself: two-two-two, the pill in the true centre on phones
// ---------------------------------------------------------------------------
async function auditBar(page, label, metrics, opts = {}) {
  const bar = await page.evaluate(() => {
    const header = document.querySelector('.header-container');
    if (!header) return null;
    const shown = (el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    };
    const box = (el) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width, height: b.height, cx: b.left + b.width / 2 };
    };
    // The bar's own buttons, not the popup menu items or the settings dialog.
    const buttons = Array.from(header.querySelectorAll('button[aria-label]'))
      .filter((el) => !el.closest('.header-add-menu') && shown(el));
    const group = header.querySelector('.slider-container');
    const pill = header.querySelector('.slider-pill');
    const pillCs = pill ? getComputedStyle(pill) : null;
    const tabs = group ? Array.from(group.querySelectorAll('.slider-button')) : [];
    const navTab = header.querySelector('.nav-tab');
    return {
      vw: window.innerWidth,
      order: buttons.map((b) => b.getAttribute('aria-label')),
      left: box(header.querySelector('.left-icons')),
      right: box(header.querySelector('.right-icons')),
      group: box(group),
      pill: pill ? { ...box(pill), opacity: parseFloat(pillCs.opacity), visibility: pillCs.visibility, cls: pill.className } : null,
      pillHidden: !!pillCs && (parseFloat(pillCs.opacity) === 0 || pillCs.visibility === 'hidden'),
      tabs: tabs.map((t) => ({ label: t.getAttribute('aria-label'), ...box(t), active: t.classList.contains('active'), inPill: group.contains(t) })),
      navTab: navTab ? { ...box(navTab), active: navTab.classList.contains('active'), ariaCurrent: navTab.getAttribute('aria-current') } : null,
      labels: Array.from(header.querySelectorAll('.nav-tab__label, .slider-button__label')).filter(shown).map((e) => (e.textContent || '').trim()),
      backArrow: !!header.querySelector('button[aria-label="Back to Map"], button[aria-label^="Back to"], button[aria-label^="Back "]'),
    };
  });
  if (!bar) {
    check(`${label}: bar audit (header present)`, false, 'no .header-container');
    return null;
  }

  // 1. Order: left to right, two-two-two.
  check(`${label}: bar order is two-two-two (Loobrary, +, Explore, Chat, Profile, Settings)`,
    JSON.stringify(bar.order) === JSON.stringify(SEL.barOrder), JSON.stringify(bar.order));

  // 2. The middle pill holds exactly Explore and Chat, both with a 44 px target.
  check(`${label}: middle pill holds only Explore and Chat`,
    bar.tabs.length === 2 && JSON.stringify(bar.tabs.map((t) => t.label)) === JSON.stringify(['Explore the map', 'Chat']) && bar.tabs.every((t) => t.inPill),
    JSON.stringify(bar.tabs.map((t) => t.label)));
  check(`${label}: the two pill tabs are the same width`,
    bar.tabs.length === 2 && Math.abs(bar.tabs[0].width - bar.tabs[1].width) <= 1,
    bar.tabs.map((t) => `${t.label} ${t.width.toFixed(1)}`).join(', '));

  const isPhone = bar.vw <= 767;
  if (isPhone) {
    // 3. Symmetry: both side groups are the same width and the pill sits in
    //    the true centre of the screen, not just between the groups.
    check(`${label}: left and right groups are the same width`,
      !!bar.left && !!bar.right && Math.abs(bar.left.width - bar.right.width) <= 0.5,
      `left ${bar.left && bar.left.width.toFixed(1)} vs right ${bar.right && bar.right.width.toFixed(1)}`);
    check(`${label}: pill group is centred in the viewport`,
      !!bar.group && Math.abs(bar.group.cx - bar.vw / 2) <= 1,
      `pill centre ${bar.group ? bar.group.cx.toFixed(1) : 'none'} vs viewport centre ${(bar.vw / 2).toFixed(1)}`);
    check(`${label}: pill group sits between the side groups`,
      !!bar.group && !!bar.left && !!bar.right && bar.group.left >= bar.left.right - 0.5 && bar.group.right <= bar.right.left + 0.5,
      JSON.stringify({ left: bar.left && bar.left.right, group: bar.group && [bar.group.left, bar.group.right], right: bar.right && bar.right.left }));
  } else {
    // Desktop: same order, with text labels on the tabs that carry names.
    check(`${label}: desktop bar shows text labels (Loobrary, Explore, Chat)`,
      ['Loobrary', 'Explore', 'Chat'].every((t) => bar.labels.includes(t)), JSON.stringify(bar.labels));
  }

  // 4. The sliding highlight follows the open view.
  if (opts.active === 'chat') {
    check(`${label}: Chat is lit and the highlight sits on the Chat half`,
      !!bar.pill && !bar.pillHidden && /active-chat/.test(bar.pill.cls) && bar.tabs[1].active && !bar.tabs[0].active,
      JSON.stringify({ pill: bar.pill && bar.pill.cls, hidden: bar.pillHidden, tabs: bar.tabs.map((t) => t.active) }));
    check(`${label}: Chat highlight covers the Chat half`,
      !!bar.pill && bar.tabs.length === 2 && Math.abs(bar.pill.left - bar.tabs[1].left) <= 1.5 && Math.abs(bar.pill.width - bar.tabs[1].width) <= 1.5,
      JSON.stringify({ pill: bar.pill && [bar.pill.left, bar.pill.width], tab: bar.tabs[1] && [bar.tabs[1].left, bar.tabs[1].width] }));
  } else if (opts.active === 'explore') {
    check(`${label}: Explore is lit and the highlight sits on the Explore half`,
      !!bar.pill && !bar.pillHidden && /active-explore/.test(bar.pill.cls) && bar.tabs[0].active && !bar.tabs[1].active,
      JSON.stringify({ pill: bar.pill && bar.pill.cls, hidden: bar.pillHidden, tabs: bar.tabs.map((t) => t.active) }));
    check(`${label}: Explore highlight covers the Explore half`,
      !!bar.pill && bar.tabs.length === 2 && Math.abs(bar.pill.left - bar.tabs[0].left) <= 1.5 && Math.abs(bar.pill.width - bar.tabs[0].width) <= 1.5,
      JSON.stringify({ pill: bar.pill && [bar.pill.left, bar.pill.width], tab: bar.tabs[0] && [bar.tabs[0].left, bar.tabs[0].width] }));
  } else if (opts.active === 'none') {
    check(`${label}: neither pill tab is lit and the pill highlight is hidden`,
      !!bar.pill && bar.pillHidden && !!bar.tabs.length && bar.tabs.every((t) => !t.active) && !/active-/.test(bar.pill.cls),
      JSON.stringify({ pill: bar.pill && bar.pill.cls, hidden: bar.pillHidden, tabs: bar.tabs.map((t) => t.active) }));
  }
  if (opts.loobrary) {
    check(`${label}: Loobrary tab shows clearly when active (filled, aria-current, label on desktop)`,
      !!bar.navTab && bar.navTab.active && bar.navTab.ariaCurrent === 'page' && (isPhone || bar.labels.includes('Loobrary')),
      JSON.stringify(bar.navTab));
  } else if (opts.loobrary === false) {
    check(`${label}: Loobrary tab is not marked when another view is open`,
      !!bar.navTab && !bar.navTab.active && !bar.navTab.ariaCurrent, JSON.stringify(bar.navTab));
  }

  // 5. The bar itself never carries a back arrow (the place page has its own).
  check(`${label}: the bar has no back arrow`, !bar.backArrow, bar.backArrow ? 'found a Back button in the header' : '');
  return bar;
}

// ---------------------------------------------------------------------------
// The audit of the shell on whatever is on screen
// ---------------------------------------------------------------------------
async function auditShell(page, label, opts = {}) {
  const raw = await page.evaluate(() => window.__audit.metrics());
  // With the keyboard open the visible area is visualViewport.height, not innerHeight.
  const visible = opts.keyboardOpen ? raw.vvHeight : raw.innerHeight;
  const metrics = { ...raw, innerHeight: visible };
  const expectChat = opts.chat !== false;

  // 1. The page itself must not scroll behind the toolbar.
  check(`${label}: document does not overflow the visible height`, raw.docScrollHeight <= raw.innerHeight + 2,
    `docScrollHeight ${raw.docScrollHeight} vs innerHeight ${raw.innerHeight}`);
  check(`${label}: shell height equals visible height`, Math.abs(metrics.shellHeight - visible) <= 1.5,
    `shell ${metrics.shellHeight} vs visible ${visible}`);

  // 2. Bottom navigation: every visible header button.
  const nav = await page.evaluate((sels) => sels.flatMap((s) => window.__audit.all(s)), SEL.navItems);
  if (!opts.keyboardOpen) {
    check(`${label}: bottom bar present (all six named buttons)`, nav.length === 6,
      `found ${nav.length}: ${nav.map((b) => b.label).join(', ')}`);
    // The bar's shape: two-two-two, the pill centred, the right tab lit.
    await auditBar(page, label, metrics, opts);
  }
  // Nav buttons that belong to the same pill group may touch, so only check
  // that each is outside the chat composer and inside the visible area.
  nav.forEach((b, i) => checkControl(`${label} nav[${i}] ${b.label}`, b, metrics));

  const appHeader = await page.evaluate((s) => window.__audit.info(s), SEL.appHeader);
  if (opts.keyboardOpen) {
    check(`${label}: bottom bar hidden while keyboard is open`,
      !appHeader || appHeader.display === 'none' || appHeader.rect.height === 0,
      appHeader ? `display ${appHeader.display} height ${appHeader.rect.height} bottom ${appHeader.rect.bottom}` : 'not found');
  } else {
    check(`${label}: bottom bar sits at the bottom edge of the visible area`,
      !!appHeader && Math.abs(appHeader.rect.bottom - metrics.innerHeight) <= 1.5,
      appHeader ? `bottom ${appHeader.rect.bottom} vs ${metrics.innerHeight}` : 'missing');
  }

  if (!expectChat) return { metrics, nav, appHeader };

  // 3. Chat composer: message box, Send, mic.
  const input = await page.evaluate((s) => window.__audit.info(s), SEL.input);
  const send = await page.evaluate((s) => window.__audit.info(s), SEL.send);
  const mic = await page.evaluate((s) => window.__audit.info(s), SEL.mic);
  const dock = await page.evaluate((s) => window.__audit.info(s), SEL.dock);
  const scrollArea = await page.evaluate((s) => window.__audit.info(s), SEL.scrollArea);
  const chatHeader = await page.evaluate((s) => window.__audit.info(s), SEL.chatHeader);

  checkControl(`${label} message box`, input, metrics, { minFontSize: 16 });
  checkControl(`${label} Send`, send, metrics);
  checkControl(`${label} mic`, mic, metrics);

  if (dock && appHeader && appHeader.display !== 'none') {
    check(`${label}: composer does not overlap the bottom bar`, !overlap(dock.rect, appHeader.rect),
      `dock bottom ${dock.rect.bottom}, bar top ${appHeader.rect.top}`);
  }
  if (dock && scrollArea) {
    check(`${label}: messages area does not overlap the composer`, !overlap(scrollArea.rect, dock.rect),
      `scroll bottom ${scrollArea.rect.bottom}, dock top ${dock.rect.top}`);
  }
  if (dock && chatHeader) {
    check(`${label}: composer is the last row of the chat (below the messages, above the bar)`,
      dock.rect.top >= chatHeader.rect.bottom - 1,
      `dock top ${dock.rect.top}, chat header bottom ${chatHeader.rect.bottom}`);
  }
  if (input && send) check(`${label}: message box and Send do not overlap`, !overlap(input.rect, send.rect), '');
  if (send && mic) check(`${label}: mic and Send do not overlap`, !overlap(send.rect, mic.rect), '');

  if (opts.thread) {
    const last = await page.evaluate((sel) => {
      const els = Array.from(document.querySelectorAll(sel));
      let best = null;
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (r.height <= 0 || r.width <= 0) continue;
        if (!best || r.bottom > best.bottom) best = { top: r.top, bottom: r.bottom, text: (el.innerText || '').slice(0, 40) };
      }
      return best;
    }, SEL.messages);
    if (last && dock && scrollArea) {
      // The end of the last message must be on screen. A message taller than
      // the scroll area is pinned to its end (its start is necessarily above
      // the fold), so only require the start when the message fits.
      const msgHeight = last.bottom - last.top;
      const fits = msgHeight <= scrollArea.rect.height - 2;
      const startOk = !fits || last.top >= scrollArea.rect.top - 1;
      check(`${label}: last message visible above the composer`,
        startOk && last.bottom <= dock.rect.top + 1 && scrollArea.scrolledToBottom,
        `last message ${last.top.toFixed(0)}..${last.bottom.toFixed(0)} (h ${msgHeight.toFixed(0)}), scroll area ${scrollArea.rect.top.toFixed(0)}..${scrollArea.rect.bottom.toFixed(0)}, composer top ${dock.rect.top.toFixed(0)}, scrolledToBottom ${scrollArea.scrolledToBottom}`);
    } else {
      check(`${label}: last message visible above the composer`, false, 'no message elements found');
    }
  }
  return { metrics, nav, appHeader, dock, input, send, mic, scrollArea, chatHeader };
}

// ---------------------------------------------------------------------------
// Scenarios
// ---------------------------------------------------------------------------
async function scenarioShellViews(browser, browserName, size, toolbar) {
  const [W, H] = size;
  const tag = `${browserName} ${W}x${H}${toolbar ? ' +toolbar' : ' no-toolbar'}`;
  const authFile = path.join(OUT, `.auth-${browserName}.json`);
  let context, page;
  try {
    ({ context, page } = await createPage(browser, W, H, toolbar, { authFile }));
    scope(tag);
    if (!(await signIn(page, authFile))) throw new Error('dev sign-in failed');
    await seedLongThread(page);

    // --- Chat (with the long conversation) ---
    await goChatFresh(page);
    await page.waitForSelector(SEL.messages, { timeout: 20000 }).catch(() => {});
    await settle(page, 700);
    await page.evaluate((s) => window.__audit.scrollToBottom(s), SEL.scrollArea);
    await settle(page, 400);
    await page.evaluate((s) => window.__audit.scrollToBottom(s), SEL.scrollArea);
    let r = await auditShell(page, 'chat', { thread: true, threadLoaded: true, active: 'chat', loobrary: false });
    await shot(page, browserName, W, H, toolbar, 'chat');

    // --- Chat, keyboard open ---
    await page.evaluate(() => window.__audit.keyboard(true));
    await settle(page, 600);
    const kb = await page.evaluate(() => window.__audit.metrics());
    check('keyboard: visualViewport shrank', kb.vvHeight < H - 100, `vvHeight ${kb.vvHeight}`);
    const rkb = await auditShell(page, 'chat+keyboard', { keyboardOpen: true, thread: true, threadLoaded: true });
    if (rkb.dock) {
      check('keyboard: composer sits directly above the keyboard',
        Math.abs(rkb.dock.rect.bottom - kb.vvHeight) <= 2 && kb.innerHeight > kb.vvHeight,
        `dock bottom ${rkb.dock.rect.bottom}, keyboard top ${kb.vvHeight}`);
    }
    check('keyboard: page did not jump (no window scroll)', kb.scrollY === 0, `scrollY ${kb.scrollY}`);
    const chatHeaderKb = await page.evaluate((s) => window.__audit.info(s), SEL.chatHeader);
    check('keyboard: chat header stays at the top', chatHeaderKb && chatHeaderKb.rect.top <= 1.5, chatHeaderKb ? `top ${chatHeaderKb.rect.top}` : 'missing');
    await shot(page, browserName, W, H, toolbar, 'chat-keyboard');

    // --- Chat, keyboard closed again ---
    await page.evaluate(() => window.__audit.keyboard(false));
    await settle(page, 600);
    const closed = await page.evaluate(() => window.__audit.metrics());
    check('keyboard closed: shell returns to the visible height', Math.abs(closed.shellHeight - closed.innerHeight) <= 1.5, `shell ${closed.shellHeight} vs ${closed.innerHeight}`);
    await auditShell(page, 'chat keyboard-closed', { thread: true, threadLoaded: true, active: 'chat', loobrary: false });

    // --- Tab switching: Chat ↔ Explore ↔ Loobrary ↔ Chat ---
    await clickNav(page, 'Explore the map');
    await settle(page, 700);
    await openChat(page);
    await auditShell(page, 'chat after Explore', { active: 'chat', loobrary: false });
    await clickNav(page, 'Loobrary');
    await settle(page, 900);
    await openChat(page);
    const afterSwitch = await auditShell(page, 'chat after Loobrary', { active: 'chat', loobrary: false });
    check('tab switching: composer still inside the visible area after switching tabs',
      !!afterSwitch.dock && afterSwitch.dock.rect.bottom <= H && !!afterSwitch.send && afterSwitch.send.rect.bottom <= H,
      afterSwitch.dock ? `dock bottom ${afterSwitch.dock.rect.bottom}` : 'missing');
    await shot(page, browserName, W, H, toolbar, 'chat-after-tabs');

    // --- Other shell views (same shell, bottom bar still visible) ---
    const viewShots = W === 375 && toolbar ? true : false;
    await clickNav(page, 'Explore the map');
    await settle(page, 1200);
    await auditShell(page, 'explore', { chat: false, active: 'explore', loobrary: false });
    if (viewShots) await shot(page, browserName, W, H, toolbar, 'explore');

    await clickNav(page, 'Loobrary');
    await settle(page, 1200);
    await auditShell(page, 'loobrary', { chat: false, active: 'none', loobrary: true });
    if (viewShots) await shot(page, browserName, W, H, toolbar, 'loobrary');

    // --- Spaces tab by its linkable address: /loobrary?tab=spaces ---
    await page.goto(BASE + '/loobrary?tab=spaces', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="spaces-panel"]', { timeout: 25000 });
    // The panel opens before its list arrives (the spaces come from the API);
    // wait for the cards so this does not sample an empty loading state.
    await page.waitForSelector('[data-testid="spaces-panel"] [data-testid="space-card"]', { timeout: 25000 }).catch(() => {});
    await settle(page, 500);
    await auditShell(page, 'spaces tab', { chat: false, active: 'none', loobrary: true });
    const spaces = await page.evaluate(async () => {
      const tabs = Array.from(document.querySelectorAll('.loobrary-tab'));
      const active = tabs.find((t) => /(^|\s)active(\s|$)/.test(t.className) || t.getAttribute('aria-selected') === 'true');
      const cards = Array.from(document.querySelectorAll('[data-testid="spaces-panel"] [data-testid="space-card"]'));
      const placeLinks = Array.from(document.querySelectorAll('[data-testid="spaces-panel"] a[href^="/place/"]')).map((a) => a.getAttribute('href'));
      const mapLinks = Array.from(document.querySelectorAll('[data-testid="spaces-panel"] a[href*="place="]')).map((a) => a.getAttribute('href'));
      let ids = [];
      try {
        const j = await fetch('/api/loobrary/loobricates').then((r) => r.json());
        ids = (Array.isArray(j.loobricates) ? j.loobricates : []).map((l) => l.id).filter(Boolean);
      } catch { ids = []; }
      const vw = window.innerWidth;
      const rects = cards.map((c) => c.getBoundingClientRect());
      const widestRight = rects.length ? Math.max(...rects.map((r) => r.right)) : 0;
      const docOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      return {
        tabs: tabs.map((t) => (t.textContent || '').trim()),
        active: active ? (active.textContent || '').trim() : null,
        panel: !!document.querySelector('[data-testid="spaces-panel"]'),
        cards: cards.length,
        placeLinks,
        mapLinks,
        ids,
        href: location.pathname + location.search,
        vw,
        widestRight: Math.round(widestRight),
        docOverflow,
      };
    });
    check('spaces tab: /loobrary?tab=spaces opens Spaces, second after Browse, and keeps the address',
      spaces.panel && !!spaces.active && /^Spaces/.test(spaces.active) && /^Browse/.test(spaces.tabs[0] || '') && /^Spaces/.test(spaces.tabs[1] || '') && spaces.href === '/loobrary?tab=spaces',
      JSON.stringify({ tabs: spaces.tabs, active: spaces.active, href: spaces.href }));
    check('spaces tab: lists every space near and far, each card opening /place/ID',
      spaces.ids.length > 0 && spaces.ids.every((id) => spaces.placeLinks.includes(`/place/${id}`)) && spaces.cards === spaces.ids.length,
      JSON.stringify({ api: spaces.ids.length, cards: spaces.cards, links: spaces.placeLinks.slice(0, 6) }));
    check('spaces tab: "Show on the map" only points at places that are listed',
      spaces.mapLinks.every((h) => spaces.ids.some((id) => h.includes(encodeURIComponent(id)))),
      JSON.stringify(spaces.mapLinks.slice(0, 6)));
    check('spaces tab: cards stay inside the screen with no sideways overflow',
      spaces.widestRight <= spaces.vw + 1 && spaces.docOverflow <= 1,
      JSON.stringify({ vw: spaces.vw, widestRight: spaces.widestRight, docOverflow: spaces.docOverflow }));
    if (viewShots) await shot(page, browserName, W, H, toolbar, 'spaces');

    await clickNav(page, 'Profile');
    await settle(page, 1200);
    await auditShell(page, 'profile', { chat: false, active: 'none', loobrary: false });
    if (viewShots) await shot(page, browserName, W, H, toolbar, 'profile');

    // Settings (a full-screen dialog)
    await clickNav(page, 'Settings');
    await page.waitForSelector('.settings-dialog', { timeout: 20000 });
    await settle(page, 700);
    // Scroll the dialog's own scroll area to its end: the last control
    // (Sign out) must be fully on screen and tappable there.
    await page.evaluate(() => {
      const dlg = document.querySelector('.settings-dialog');
      if (!dlg) return;
      const scrollers = Array.from(dlg.querySelectorAll('*')).filter((el) => {
        const cs = getComputedStyle(el);
        return /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 2;
      });
      scrollers.forEach((el) => { el.scrollTop = el.scrollHeight; });
    });
    await settle(page, 400);
    const settings = await page.evaluate(() => {
      const dlg = document.querySelector('.settings-dialog');
      const b = dlg.getBoundingClientRect();
      const footer = dlg.querySelector('.settings-footer');
      const fb = footer ? footer.getBoundingClientRect() : null;
      // Visible band: inside the dialog and not under its sticky footer.
      const bandTop = Math.max(0, b.top);
      const bandBottom = Math.min(window.innerHeight, b.bottom, fb ? fb.top : Infinity);
      const measure = (el) => {
        const bb = el.getBoundingClientRect();
        const cx = bb.left + bb.width / 2, cy = bb.top + bb.height / 2;
        const topEl = document.elementFromPoint(cx, cy);
        return { rect: { top: bb.top, bottom: bb.bottom, left: bb.left, right: bb.right, width: bb.width, height: bb.height },
          label: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 30),
          hit: !topEl ? 'none' : (topEl === el || el.contains(topEl) ? 'self' : (topEl.contains(el) ? 'ancestor' : 'other')),
          topTag: topEl ? `${topEl.tagName}.${(topEl.className || '').toString().slice(0, 60)}` : 'none' };
      };
      const close = dlg.querySelector('button[aria-label="Close settings"]') || dlg.querySelector('.settings-close');
      const signOut = Array.from(dlg.querySelectorAll('button')).find((el) => /sign out/i.test(el.innerText || '')) || null;
      const buttons = Array.from(dlg.querySelectorAll('button')).filter((el) => {
        const cs = getComputedStyle(el);
        const bb = el.getBoundingClientRect();
        return cs.display !== 'none' && cs.visibility !== 'hidden' && bb.width > 0 && bb.height > 0
          && bb.top >= bandTop - 0.5 && bb.bottom <= bandBottom + 0.5;
      }).map(measure);
      return {
        rect: { top: b.top, bottom: b.bottom, left: b.left, right: b.right, width: b.width, height: b.height },
        close: close ? measure(close) : null,
        signOut: signOut ? measure(signOut) : null,
        buttons,
        fits: b.top >= -0.5 && b.bottom <= window.innerHeight + 0.5 && b.left >= -0.5 && b.right <= window.innerWidth + 0.5,
        innerHeight: window.innerHeight,
        innerWidth: window.innerWidth,
      };
    });
    const m1 = await page.evaluate(() => window.__audit.metrics());
    check('settings: dialog fits inside the visible area', settings.fits, JSON.stringify(settings.rect));
    checkControl('settings close button', settings.close, m1);
    check('settings: Sign out reachable at the end of the dialog',
      !!settings.signOut && settings.signOut.hit === 'self' && settings.signOut.rect.width >= 44 && settings.signOut.rect.height >= 44,
      JSON.stringify(settings.signOut));
    const badSettings = settings.buttons.filter((b) => b.rect.width < 44 || b.rect.height < 44 || b.hit !== 'self');
    check('settings: visible buttons are tappable', badSettings.length === 0, JSON.stringify(badSettings.slice(0, 3)));
    if (viewShots) await shot(page, browserName, W, H, toolbar, 'settings');
    await page.locator('.settings-close').first().click();
    await settle(page, 500);

    // Companion picker (Change companion sheet, opened from the chat header)
    await openChat(page);
    await page.locator('.chat-identity-trigger').first().click();
    await page.waitForSelector('[data-testid="companion-manager"]', { timeout: 20000 });
    await settle(page, 800);
    const cm = await page.evaluate(() => {
      const dlg = document.querySelector('[data-testid="companion-manager"]');
      const b = dlg.getBoundingClientRect();
      const btns = Array.from(dlg.querySelectorAll('button')).filter((el) => {
        const cs = getComputedStyle(el);
        const bb = el.getBoundingClientRect();
        return cs.display !== 'none' && cs.visibility !== 'hidden' && bb.width > 0 && bb.height > 0;
      });
      const last = btns[btns.length - 1];
      const lb = last ? last.getBoundingClientRect() : null;
      const close = dlg.querySelector('button[aria-label^="Close"]');
      const cb = close ? close.getBoundingClientRect() : null;
      return {
        rect: { top: b.top, bottom: b.bottom, left: b.left, right: b.right, width: b.width, height: b.height },
        close: cb ? { top: cb.top, bottom: cb.bottom, left: cb.left, right: cb.right, width: cb.width, height: cb.height } : null,
        confirm: (() => {
          const c = dlg.querySelector('[data-testid="confirm-companion-button"]');
          if (!c) return null;
          const r = c.getBoundingClientRect();
          const cs = getComputedStyle(c);
          if (cs.display === 'none' || cs.visibility === 'hidden' || r.width === 0) return null;
          const topEl = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return { rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height },
            hit: !topEl ? 'none' : (topEl === c || c.contains(topEl) ? 'self' : 'other') };
        })(),
        buttons: btns.length,
        lastButton: lb ? { label: (last.innerText || '').trim().slice(0, 30), top: lb.top, bottom: lb.bottom, width: lb.width, height: lb.height } : null,
      };
    });
    const m2 = await page.evaluate(() => window.__audit.metrics());
    check('companion picker: dialog fits inside the visible area', cm.rect.top >= -0.5 && cm.rect.bottom <= m2.innerHeight + 0.5, JSON.stringify(cm.rect));
    if (cm.confirm) {
      checkControl('companion picker primary action', cm.confirm, m2);
      check('companion picker: primary action not behind the bottom bar', cm.confirm.rect.bottom <= m2.innerHeight, `bottom ${cm.confirm.rect.bottom} vs ${m2.innerHeight}`);
    }
    if (viewShots) await shot(page, browserName, W, H, toolbar, 'companion');
    await page.locator('[data-testid="companion-manager"] button[aria-label^="Close"]').first().click().catch(() => {});
    await settle(page, 400);

    // + menu
    await clickNav(page, 'Add menu');
    await page.waitForSelector('.header-add-menu', { timeout: 15000 });
    await settle(page, 400);
    const addMenu = await page.evaluate(() => {
      const menu = document.querySelector('.header-add-menu');
      const b = menu.getBoundingClientRect();
      const items = Array.from(menu.querySelectorAll('button')).map((el) => {
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const topEl = document.elementFromPoint(cx, cy);
        return { rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height },
          hit: !topEl ? 'none' : (topEl === el || el.contains(topEl) ? 'self' : 'other'),
          label: (el.innerText || '').trim().slice(0, 24) };
      });
      return { rect: { top: b.top, bottom: b.bottom, left: b.left, right: b.right, width: b.width, height: b.height }, items };
    });
    check('+ menu: inside the visible area', addMenu.rect.top >= -0.5 && addMenu.rect.bottom <= m2.innerHeight + 0.5 && addMenu.rect.left >= -0.5 && addMenu.rect.right <= m2.innerWidth + 0.5, JSON.stringify(addMenu.rect));
    addMenu.items.forEach((it, i) => checkControl(`+ menu item[${i}] ${it.label}`, it, m2));
    if (viewShots) await shot(page, browserName, W, H, toolbar, 'add-menu');
    await page.keyboard.press('Escape').catch(() => {});
    await settle(page, 300);

    // Place page (in-app place profile, deep link)
    await page.goto(`${BASE}/?view=LoobricateProfile&loobricate=loob-place-futura-house`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="loobricate-profile"]', { timeout: 25000 });
    await settle(page, 1200);
    await auditShell(page, 'place page', { chat: false, active: 'explore', loobrary: false });
    const place = await page.evaluate(() => {
      const m = window.__audit.metrics();
      const content = document.querySelector('.app-content');
      const container = document.querySelector('[data-testid="loobricate-profile"]');
      const header = document.querySelector('.header-container');
      const b = content ? content.getBoundingClientRect() : null;
      const hb = header ? header.getBoundingClientRect() : null;
      return { metrics: m, contentBottom: b ? b.bottom : null, barTop: hb ? hb.top : null, containerHeight: container ? container.getBoundingClientRect().height : null };
    });
    check('place page: content area ends above the bottom bar', place.contentBottom !== null && place.barTop !== null && place.contentBottom <= place.barTop + 0.5,
      `content bottom ${place.contentBottom}, bar top ${place.barTop}`);
    // Scroll the place content to its end: the last action must be reachable.
    await page.evaluate(() => { const c = document.querySelector('.app-content'); if (c) c.scrollTop = c.scrollHeight; });
    await settle(page, 600);
    const placeBottom = await page.evaluate(() => {
      const c = document.querySelector('.app-content');
      if (!c) return null;
      const cr = c.getBoundingClientRect();
      const exitBar = document.querySelector('.place-exit-bar');
      const eb = exitBar ? exitBar.getBoundingClientRect() : null;
      const exitBtn = exitBar ? exitBar.querySelector('button') : null;
      const exitRect = exitBtn ? exitBtn.getBoundingClientRect() : null;
      const topEl = exitRect ? document.elementFromPoint(exitRect.left + exitRect.width / 2, exitRect.top + exitRect.height / 2) : null;
      const visibleButtons = Array.from(document.querySelectorAll('[data-testid="loobricate-profile"] .place-btn'))
        .filter((el) => {
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 && r.bottom > cr.top && r.top < cr.bottom;
        })
        .map((el) => {
          const r = el.getBoundingClientRect();
          const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return { label: (el.innerText || '').trim().slice(0, 24), top: r.top, bottom: r.bottom, width: r.width, height: r.height,
            hit: !t ? 'none' : (t === el || el.contains(t) ? 'self' : 'other') };
        });
      return {
        reachedEnd: c.scrollTop + c.clientHeight >= c.scrollHeight - 2,
        noHorizontalOverflow: c.scrollWidth <= window.innerWidth + 1,
        exitVisible: !!(eb && exitRect && exitRect.top >= cr.top - 1 && exitRect.bottom <= cr.bottom + 1),
        exitHit: !exitRect ? 'none' : (topEl === exitBtn || (exitBtn && exitBtn.contains(topEl)) ? 'self' : 'other'),
        exitSize: exitRect ? { w: exitRect.width, h: exitRect.height } : null,
        visibleButtons,
      };
    });
    if (placeBottom) {
      const bad = placeBottom.visibleButtons.filter((b) => b.width < 44 || b.height < 44 || b.hit !== 'self');
      check('place page: scrolls to its end without sideways overflow', placeBottom.reachedEnd && placeBottom.noHorizontalOverflow, JSON.stringify({ reachedEnd: placeBottom.reachedEnd, noHorizontalOverflow: placeBottom.noHorizontalOverflow }));
      check('place page: Back to map stays visible at the top of the content', placeBottom.exitVisible && placeBottom.exitHit === 'self' && placeBottom.exitSize && placeBottom.exitSize.w >= 44 && placeBottom.exitSize.h >= 44,
        JSON.stringify({ exitVisible: placeBottom.exitVisible, exitHit: placeBottom.exitHit, exitSize: placeBottom.exitSize }));
      check('place page: every on-screen place action is 44 px and tappable', bad.length === 0, JSON.stringify(bad.slice(0, 3)));
    }
    if (viewShots) await shot(page, browserName, W, H, toolbar, 'place');

    // --- Rotation: landscape with a 64 px toolbar, then back ---
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.header-container', { timeout: 30000 });
    await settle(page, 800);
    await page.setViewportSize({ width: H, height: W });
    await settle(page, 500);
    // Reload so the rewritten stylesheet matches the landscape toolbar.
    await goChatFresh(page);
    const rot = await page.evaluate(() => window.__audit.metrics());
    const rotChat = await auditShell(page, 'landscape', { active: 'chat', loobrary: false });
    if (rotChat.dock) {
      check('landscape: composer inside the visible area', rotChat.dock.rect.bottom <= rot.innerHeight + 0.5, `dock bottom ${rotChat.dock.rect.bottom} vs ${rot.innerHeight}`);
    }
    await page.setViewportSize({ width: W, height: H });
    await goChatFresh(page);
    const back = await auditShell(page, 'portrait again', { active: 'chat', loobrary: false });
    check('rotation round trip: composer still visible', !!back.dock && back.dock.rect.bottom <= H, back.dock ? `dock bottom ${back.dock.rect.bottom}` : 'missing');
  } finally {
    await context?.close().catch(() => {});
  }
}

async function scenarioDesktop() {
  const [W, H] = DESKTOP;
  const tag = `desktop ${W}x${H}`;
  const browser = await chromium.launch(LAUNCH_CHROMIUM);
  let context, page;
  try {
    ({ context, page } = await createPage(browser, W, H, 0, { mobile: false, userAgent: undefined }));
    scope(tag);
    await signIn(page, path.join(OUT, '.auth-desktop.json'));
    await seedLongThread(page);
    await goChatFresh(page);
    await page.waitForSelector(SEL.messages, { timeout: 20000 }).catch(() => {});
    await settle(page, 700);
    await page.evaluate((s) => window.__audit.scrollToBottom(s), SEL.scrollArea);
    await settle(page, 400);
    await page.evaluate((s) => window.__audit.scrollToBottom(s), SEL.scrollArea);
    let m = await page.evaluate(() => window.__audit.metrics());
    check('desktop: shell fills the window', Math.abs(m.shellHeight - m.innerHeight) <= 1.5, `shell ${m.shellHeight} vs ${m.innerHeight}`);
    const send = await page.evaluate((s) => window.__audit.info(s), SEL.send);
    const input = await page.evaluate((s) => window.__audit.info(s), SEL.input);
    const mic = await page.evaluate((s) => window.__audit.info(s), SEL.mic);
    const footer = await page.evaluate((s) => window.__audit.info(s), '.footer-container');
    checkControl('desktop message box', input, m);
    checkControl('desktop Send', send, m);
    checkControl('desktop mic', mic, m);
    const dock = await page.evaluate((s) => window.__audit.info(s), SEL.dock);
    if (dock && footer && footer.display !== 'none') {
      check('desktop: composer does not overlap the footer', !overlap(dock.rect, footer.rect), `dock bottom ${dock.rect.bottom}, footer top ${footer.rect.top}`);
    }
    const hdr = await page.evaluate((s) => window.__audit.all(s), SEL.navItems);
    hdr.forEach((b, i) => checkControl(`desktop nav[${i}] ${b.label}`, b, m));
    check('desktop: bottom bar has all six named buttons in two-two-two order', hdr.length === 6,
      `found ${hdr.length}: ${hdr.map((b) => b.label).join(', ')}`);
    await auditBar(page, 'desktop', m, { active: 'chat', loobrary: false });
    await shot(page, 'chromium', W, H, 0, 'chat');
  } finally {
    await context?.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

async function shot(page, browserName, W, H, toolbar, name) {
  if (!SCREENSHOTS) return;
  const file = path.join(OUT, `${browserName}-${W}x${H}${toolbar ? '' : '-notoolbar'}-${name}.png`);
  try {
    await page.screenshot({ path: file });
  } catch {
    /* screenshots are evidence, not an assertion */
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
fs.mkdirSync(OUT, { recursive: true });

for (const browserName of BROWSERS) {
  const browser = browserName === 'webkit' ? await webkit.launch() : await chromium.launch(LAUNCH_CHROMIUM);
  for (const [W, H] of SIZES) {
    // toolbar shown (the bug) and toolbar hidden (the other state) on two
    // sizes; toolbar shown only for the rest.
    const toolbars = W === 375 || W === 320 ? [TOOLBAR, 0] : [TOOLBAR];
    for (const toolbar of toolbars) {
      try {
        await scenarioShellViews(browser, browserName, [W, H], toolbar);
      } catch (err) {
        check(`${browserName} ${W}x${H}${toolbar ? '' : ' no-toolbar'}: scenario completed`, false, String(err && err.stack ? err.stack : err).slice(0, 500));
      }
    }
  }
  await browser.close().catch(() => {});
}

try {
  await scenarioDesktop();
} catch (err) {
  check('desktop: scenario completed', false, String(err && err.message ? err.message : err).slice(0, 300));
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------
const failed = results.filter((r) => !r.ok);
const byScope = new Map();
for (const r of results) {
  const k = r.scope || '(no scope)';
  if (!byScope.has(k)) byScope.set(k, { pass: 0, fail: 0 });
  const s = byScope.get(k);
  if (r.ok) s.pass++;
  else s.fail++;
}

for (const [k, s] of byScope) {
  console.log(`${s.fail === 0 ? 'PASS' : 'FAIL'}  ${k}  (${s.pass} passed, ${s.fail} failed)`);
}
if (failed.length) {
  console.log('\nFailures:');
  for (const f of failed.slice(0, 120)) console.log(`  ✗ [${f.scope}] ${f.name}${f.detail ? ` — ${f.detail}` : ''}`);
  if (failed.length > 120) console.log(`  … and ${failed.length - 120} more`);
}
console.log(`\n${results.length - failed.length}/${results.length} checks passed. Screenshots: ${OUT}`);

fs.writeFileSync(
  path.join(OUT, 'report.json'),
  JSON.stringify({ base: BASE, sizes: SIZES, toolbar: TOOLBAR, safeBottom: SAFE_BOTTOM, passed: results.length - failed.length, total: results.length, results }, null, 2)
);

process.exit(failed.length && !ALLOW_FAILURES ? 1 : 0);
