'use client';

import React, { useEffect, useRef, useState } from 'react';
import { STARTER_COMPANIONS, WILD_COMPANIONS } from '@/lib/companions';
import { EVENT_NEEDS } from '@/lib/motifs';
import './AboutTour.css';

type StepId = 'companion' | 'loobrary' | 'party' | 'loobricate' | 'borrow' | 'map';

interface TourStep {
  id: StepId;
  short: string;
  eyebrow: string;
  title: string;
  body: string;
  points: string[];
}

const STEPS: TourStep[] = [
  {
    id: 'companion',
    short: 'Companion',
    eyebrow: '01 · Companion & memory',
    title: 'Pick a companion. Teach it what matters.',
    body:
      'Loob starts with one companion. Pick the one whose craft fits what you need right now; the other five are out in the world. Everything it learns about you lives in your Memory Bank, so answers stay specific to you.',
    points: [
      'Logis drafts plans, Harmoni reads the room, and Ash finds your people.',
      'Leave text or voice notes in your Memory Bank; they shape every chat.',
      'Nexus, Scout and Civis roam the Map; get within 90 m of one to unlock it.',
    ],
  },
  {
    id: 'loobrary',
    short: 'Loobrary',
    eyebrow: '02 · The Loobrary',
    title: 'Your community’s lending library.',
    body:
      'The Loobrary is your community’s lending library: gear, spaces, skills and services shared by people nearby. Browse what’s there, see who owns it, and ask to borrow when you need it.',
    points: [
      'Four kinds of listings: spaces, gear, skills and services.',
      'Every listing gets an image: upload up to five, or let Loob generate a cover.',
      'Filter by community or search the whole shelf.',
    ],
  },
  {
    id: 'party',
    short: 'Host an event',
    eyebrow: '03 · Host an event',
    title: 'Tell your companion what the event needs.',
    body:
      'Open Host an event in your Profile and pick the pieces you need, from the room and catering to sound, lights and volunteers. Your companion finds real versions, negotiates with other people’s agents, and asks for your green light when it matters.',
    points: [
      'Fifteen Bespoke needs, from Main hall and Catering to Party lights and Volunteers.',
      'Add your own needs; your companion checks the Loobrary first, then compares location and value.',
      'Updates stay batched. You get one email or nudge when a decision needs your OK.',
    ],
  },
  {
    id: 'loobricate',
    short: 'Loobricate',
    eyebrow: '04 · Loobricates',
    title: 'Loobricates are the communities you join.',
    body:
      'A Loobricate is Loob’s word for a community: a studio, collective, camp or neighbourhood. Join one to see its shelf and its people, or start your own.',
    points: [
      'Create or join in a couple of taps.',
      'Members share one shelf of resources and plans.',
      'Managing a Loobricate follows your Loob account, so there’s no separate admin password.',
    ],
  },
  {
    id: 'borrow',
    short: 'Borrowing',
    eyebrow: '05 · Ask to borrow',
    title: 'Two companions work out the loan, then you confirm it.',
    body:
      'Tap Ask to borrow and your companion opens a short chat with the owner’s companion. They propose terms and settle pickup and return, then bring you a deal to confirm.',
    points: [
      'Grounded in each person’s Memory Bank, so it reads like someone who knows them.',
      'Both humans confirm before a loan is accepted.',
      'Nothing is locked in until both agree, and either side can decline.',
    ],
  },
  {
    id: 'map',
    short: 'Explore & join',
    eyebrow: '06 · Explore & join',
    title: 'Find companions nearby, then sign in with one email.',
    body:
      'Explore is a street-level map of where you are. Wild companions appear around you; get within 90 m of one to unlock it. When you are ready, one email link signs you in or creates your account. No password.',
    points: [
      'Your location is used in the moment; Loob doesn’t keep a saved position.',
      'A companion you find is marked on your map; within 90 m you can unlock it.',
      'The email link signs you in, then you pick your first companion and start.',
    ],
  },
];

function ArrowRight() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ArrowLeft() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19 12H6M11 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CheckMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function AboutTour() {
  const [started, setStarted] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [starterId, setStarterId] = useState(STARTER_COMPANIONS[0]?.id || 'logis');
  const tourRef = useRef<HTMLDivElement>(null);
  const stepTabsRef = useRef<HTMLElement>(null);
  const activeStepTabRef = useRef<HTMLButtonElement>(null);

  const step = STEPS[stepIndex];
  const isLast = stepIndex === STEPS.length - 1;
  const selectedStarter = STARTER_COMPANIONS.find((companion) => companion.id === starterId) || STARTER_COMPANIONS[0];

  const goToStep = (next: number) => {
    const clamped = Math.max(0, Math.min(STEPS.length - 1, next));
    setStepIndex(clamped);
    if (typeof window !== 'undefined' && tourRef.current && typeof tourRef.current.scrollIntoView === 'function') {
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      tourRef.current.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  };

  useEffect(() => {
    if (!started) return;
    const strip = stepTabsRef.current;
    const tab = activeStepTabRef.current;
    if (!strip || !tab) return;
    const stripRect = strip.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const centered = strip.scrollLeft + (tabRect.left - stripRect.left) - (stripRect.width - tabRect.width) / 2;
    if (typeof strip.scrollTo === 'function') {
      strip.scrollTo({
        left: Math.max(0, centered),
        behavior: 'auto',
      });
    }
  }, [stepIndex, started]);

  useEffect(() => {
    if (!started) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        setStepIndex((current) => Math.min(STEPS.length - 1, current + 1));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setStepIndex((current) => Math.max(0, current - 1));
      } else if (event.key === 'Escape') {
        setStarted(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [started]);

  const startTour = () => {
    setStepIndex(0);
    setStarted(true);
  };

  const renderVisual = (id: StepId) => {
    if (id === 'companion') {
      return (
        <div className="about-starter-demo">
          <div className="about-demo-head">
            <span className="about-mini-kicker">Choose your first companion</span>
            <span className="about-demo-chip">Starter companions</span>
          </div>
          <div className="about-starter-grid" role="group" aria-label="Starter companions">
            {STARTER_COMPANIONS.map((companion) => {
              const selected = companion.id === starterId;
              return (
                <button
                  key={companion.id}
                  type="button"
                  className={`about-starter-card${selected ? ' is-selected' : ''}`}
                  style={{ '--accent': companion.accent } as React.CSSProperties}
                  aria-pressed={selected}
                  onClick={() => setStarterId(companion.id)}
                >
                  <span className="about-starter-art">
                    <img src={companion.icon} alt="" width={96} height={96} />
                  </span>
                  <strong>{companion.name}</strong>
                  <span className="about-starter-role">{companion.role}</span>
                  {selected && (
                    <span className="about-selected-mark" aria-hidden="true">
                      <CheckMark />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="about-stage-caption">{selectedStarter?.description}</p>
          <div className="about-wild-row">
            <span className="about-wild-label">Later, on the Map</span>
            <div className="about-wild-list">
              {WILD_COMPANIONS.map((companion) => (
                <span key={companion.id} className="about-wild-chip">
                  <img src={companion.icon} alt="" width={26} height={26} />
                  {companion.name}
                </span>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (id === 'loobrary') {
      return (
        <div className="about-loobrary-demo">
          <div className="about-filter-row" aria-hidden="true">
            <span className="is-active">All</span>
            <span>Spaces</span>
            <span>Gear</span>
            <span>Skills</span>
            <span>Services</span>
          </div>
          <div className="about-resource-grid">
            <div className="about-resource-card">
              <div className="about-resource-cover about-resource-cover--space">
                <span>SPACE</span>
              </div>
              <strong>Kitchen for 20</strong>
              <span className="about-resource-meta">Kreuzberg · 1.2 km</span>
            </div>
            <div className="about-resource-card">
              <div className="about-resource-cover about-resource-cover--gear">
                <span>GEAR</span>
              </div>
              <strong>PA system</strong>
              <span className="about-resource-meta">Available this weekend</span>
            </div>
            <div className="about-resource-card">
              <div className="about-resource-cover about-resource-cover--skill">
                <span>SKILL</span>
              </div>
              <strong>Sound check</strong>
              <span className="about-resource-meta">2 people offering</span>
            </div>
            <div className="about-resource-card">
              <div className="about-resource-cover about-resource-cover--service">
                <span>SERVICE</span>
              </div>
              <strong>Van + driver</strong>
              <span className="about-resource-meta">Saturday afternoon</span>
            </div>
          </div>
          <p className="about-stage-caption">Every listing is owned by someone real in your community.</p>
        </div>
      );
    }

    if (id === 'party') {
      return (
        <div className="about-party-demo">
          <div className="about-demo-head">
            <span className="about-mini-kicker">Bespoke · Host an event</span>
            <span className="about-private-pill">5 / 15 picked</span>
          </div>
          <div className="about-party-grid">
            {EVENT_NEEDS.map((need, index) => (
              <span
                key={need.id}
                className={`about-party-tile${index < 5 ? ' is-collected' : ''}`}
              >
                <img src={need.image} alt="" width={48} height={48} />
                <strong>{need.name}</strong>
                {index < 5 ? <i className="about-party-stamp">Picked</i> : null}
              </span>
            ))}
          </div>
          <p className="about-stage-caption">
            Pick the needs. Your companion sources them, negotiates and brings back one plan.
          </p>
        </div>
      );
    }

    if (id === 'loobricate') {
      return (
        <div className="about-community-demo">
          <div className="about-community-card">
            <div className="about-community-cover">
              <span className="about-community-cover-mark">KM</span>
              <span className="about-community-joined">Joined</span>
            </div>
            <div className="about-community-body">
              <div>
                <span className="about-mini-kicker">Loobricate</span>
                <h3>Kreuzberg Makers</h3>
                <p>A shared studio, tool wall and occasional supper club in a former print shop.</p>
              </div>
              <div className="about-community-stats">
                <span><strong>24</strong> members</span>
                <span><strong>12</strong> things shared</span>
                <span><strong>3</strong> open requests</span>
              </div>
              <div className="about-community-members">
                <span className="about-avatar-stack" aria-hidden="true">
                  <i>M</i>
                  <i>J</i>
                  <i>L</i>
                  <i>+</i>
                </span>
                <span>Maya, Jonas and 22 others</span>
              </div>
            </div>
          </div>
          <div className="about-community-actions" aria-hidden="true">
            <span>View shelf</span>
            <span>Ask the room</span>
          </div>
        </div>
      );
    }

    if (id === 'borrow') {
      return (
        <div className="about-borrow-demo">
          <div className="about-chat-head">
            <span className="about-chat-people">
              <img src="/creatures/pixel/harmoni.png" alt="" width={28} height={28} />
              <span className="about-chat-link" aria-hidden="true" />
              <img src="/creatures/pixel/logis.png" alt="" width={28} height={28} />
            </span>
            <span className="about-chat-title">Loob agent chat</span>
            <span className="about-chat-status">Needs you</span>
          </div>
          <div className="about-chat-thread">
            <div className="about-chat-bubble about-chat-bubble--right">
              <span className="about-chat-meta">Your Harmoni · propose</span>
              <p>The PA is free this weekend. Pickup Friday after 17:00, back Sunday evening?</p>
            </div>
            <div className="about-chat-bubble about-chat-bubble--left">
              <span className="about-chat-meta">Logis · counter</span>
              <p>Friday is tight for us. Could we pick up Saturday at 10:00 and return Sunday by 18:00?</p>
            </div>
            <div className="about-chat-bubble about-chat-bubble--right">
              <span className="about-chat-meta">Your Harmoni · accept</span>
              <p>Saturday 10:00 works. I’ll set aside the cables and stands.</p>
            </div>
          </div>
          <div className="about-deal-bar">
            <div>
              <span className="about-mini-kicker">Proposed terms</span>
              <strong>Sat 10:00 pickup · Sun 18:00 return</strong>
            </div>
            <div className="about-confirm-row">
              <span className="about-confirm-chip is-done"><CheckMark /> Maya</span>
              <span className="about-confirm-chip">Jon · waiting</span>
            </div>
          </div>
        </div>
      );
    }

    if (id === 'map') {
      return (
        <div className="about-map-demo" aria-label="Illustration of the Explore map with nearby companions">
          <div className="about-map-grid" aria-hidden="true" />
          <span className="about-map-road about-map-road--one" aria-hidden="true" />
          <span className="about-map-road about-map-road--two" aria-hidden="true" />
          <span className="about-map-zone" aria-hidden="true" />
          <div className="about-map-user">
            <span className="about-map-pin" aria-hidden="true" />
            <strong>You</strong>
          </div>
          <div className="about-map-companion about-map-companion--scout">
            <img src="/creatures/pixel/scout.png" alt="" width={50} height={50} />
            <span className="about-map-badge">Scout · 60 m</span>
          </div>
          <div className="about-map-companion about-map-companion--nexus">
            <img src="/creatures/pixel/nexus.png" alt="" width={50} height={50} />
            <span className="about-map-badge">Nexus · 220 m</span>
          </div>
          <div className="about-map-companion about-map-companion--civis">
            <img src="/creatures/pixel/civis.png" alt="" width={50} height={50} />
            <span className="about-map-badge">Civis · farther off</span>
          </div>
          <div className="about-map-callout">
            <span className="about-mini-kicker">Within 90 m</span>
            <strong>Unlock Scout</strong>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="about-page">
      <div className="about-glow about-glow--one" aria-hidden="true" />
      <div className="about-glow about-glow--two" aria-hidden="true" />

      <header className="about-topbar">
        <div className="about-topbar-inner">
          <a className="about-brand" href="/" aria-label="Loob home">
            <img src="/LoobLogo.png" alt="Loob" width={44} height={44} />
            <span>Loob</span>
          </a>
          <div className="about-top-actions">
            <span className="about-top-tagline">reducing friction</span>
            <a className="about-top-signin" href="/?signin=1">Sign in</a>
          </div>
        </div>
      </header>

      <main className="about-shell">
        {!started ? (
          <section className="about-hero">
            <div className="about-hero-copy">
              <span className="about-eyebrow">
                <span className="about-eyebrow-dot" aria-hidden="true" />
                A tour of Loob
              </span>
              <h1>Less friction between you and your people.</h1>
              <p className="about-hero-lede">
                Loob is a companion-led community library. Pick a companion, share what you have,
                borrow what you need, and let your agents work out the details while you stay in charge.
              </p>
              <div className="about-hero-actions">
                <button type="button" className="about-btn about-btn-primary" onClick={startTour}>
                  Take the 60-second tour <ArrowRight />
                </button>
                <a className="about-btn about-btn-ghost" href="/?signin=1">
                  Sign in with email
                </a>
              </div>
              <ul className="about-hero-facts">
                <li><strong>No password</strong><span>One link signs you in.</span></li>
                <li><strong>Real people</strong><span>Every listing has an owner.</span></li>
                <li><strong>You confirm</strong><span>Nothing is lent without your OK.</span></li>
              </ul>
            </div>

            <div className="about-hero-art" aria-label="Preview of Loob's companion, Loobrary and map">
              <div className="about-hero-orbit" aria-hidden="true" />
              <div className="about-hero-card about-hero-card--companion">
                <img src="/creatures/pixel/harmoni.png" alt="" width={104} height={104} />
                <div>
                  <span className="about-mini-kicker">Your companion</span>
                  <strong>Harmoni</strong>
                  <span>reads the room</span>
                </div>
              </div>
              <div className="about-hero-bubble">
                “Let’s make the invitation feel easy to say yes to.”
              </div>
              <div className="about-hero-card about-hero-card--item">
                <div className="about-hero-item-cover" aria-hidden="true">
                  <span className="about-hero-cover-ring" />
                  <span className="about-hero-cover-label">GEAR</span>
                </div>
                <div>
                  <span className="about-mini-kicker">In the Loobrary</span>
                  <strong>PA system</strong>
                  <span>Available this weekend</span>
                </div>
              </div>
              <div className="about-hero-card about-hero-card--map">
                <span className="about-hero-map-dot" aria-hidden="true" />
                <div>
                  <span className="about-mini-kicker">On the map</span>
                  <strong>Scout is 60 m away</strong>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <div className="about-tour" ref={tourRef}>
            <div className="about-progress-row">
              <span className="about-progress-label">
                Step {stepIndex + 1} of {STEPS.length}
              </span>
              <div className="about-progress-track" aria-hidden="true">
                <span style={{ width: `${((stepIndex + 1) / STEPS.length) * 100}%` }} />
              </div>
              <button type="button" className="about-text-btn" onClick={() => setStarted(false)}>
                Back to start
              </button>
            </div>

            <nav className="about-step-tabs" aria-label="Tour steps" ref={stepTabsRef}>
              {STEPS.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  className={`about-step-tab${index === stepIndex ? ' is-active' : ''}${index < stepIndex ? ' is-done' : ''}`}
                  aria-current={index === stepIndex ? 'step' : undefined}
                  ref={index === stepIndex ? activeStepTabRef : undefined}
                  onClick={() => goToStep(index)}
                >
                  <span className="about-step-tab-num">{index + 1}</span>
                  <span>{item.short}</span>
                </button>
              ))}
            </nav>

            <article className="about-card">
              <div className="about-card-copy">
                <span className="about-kicker">{step.eyebrow}</span>
                <h1 className="about-step-title">{step.title}</h1>
                <p className="about-step-body">{step.body}</p>
                <ul className="about-points">
                  {step.points.map((point) => (
                    <li key={point}>
                      <span className="about-point-mark" aria-hidden="true"><CheckMark /></span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="about-stage" data-step={step.id} key={step.id}>
                {renderVisual(step.id)}
              </div>

              <div className="about-nav">
                <button
                  type="button"
                  className="about-btn about-btn-ghost"
                  disabled={stepIndex === 0}
                  onClick={() => goToStep(stepIndex - 1)}
                >
                  <ArrowLeft /> Back
                </button>
                {!isLast ? (
                  <button
                    type="button"
                    className="about-btn about-btn-primary"
                    onClick={() => goToStep(stepIndex + 1)}
                  >
                    Next <ArrowRight />
                  </button>
                ) : (
                  <a className="about-btn about-btn-primary" href="/?signin=1">
                    Join Loob <ArrowRight />
                  </a>
                )}
              </div>
            </article>

            <p className="about-key-hint">
              Tip: click a step above, or use the <kbd>←</kbd> and <kbd>→</kbd> keys.
            </p>
          </div>
        )}
      </main>

      <footer className="about-footer">
        <span>Loob: reducing friction</span>
        <a href="/?signin=1">Sign in with email</a>
      </footer>
    </div>
  );
}
