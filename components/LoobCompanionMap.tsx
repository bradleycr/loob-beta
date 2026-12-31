"use client";

// Loob Companion Map — a live map of the companions in your world.
// Open-source stack: MapLibre GL JS (BSD-3) + OpenFreeMap dark vector basemap
// (OpenMapTiles schema, OpenStreetMap data, no API key).
//
// Your companion walks beside your pin. Everyone else is still wild:
// get within reach of a wild companion to unlock them into your circle, then
// choose in chat who walks with you. Unlocking never changes your companion.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import maplibregl, { Map as MlMap, Marker, type MapMouseEvent } from "maplibre-gl";
import { buildLandmarkIconImage, landmarkIconId } from "@/lib/map/landmarkMapIcons";
import { fetchLandmarkFootprint, type LandmarkFootprint } from "@/lib/map/landmarkFootprints";
import { pixelIconKeys, pickSpaceIconKey } from "@/lib/map/spaceIconArt";
import "maplibre-gl/dist/maplibre-gl.css";
import "./LoobCompanionMap.css";
import { useGlobalState } from "./GlobalStateContext";
import type { Companion } from "./GlobalStateContext";
import AvatarFigure from "./AvatarFigure";
import { normalizeAvatar, avatarFigureMarkup } from "@/lib/avatar";
import {
  GeolocationFlow,
  currentGeoEnvironment,
  locationFailureMessage,
  hasGrantedLocationPermission,
  type GeoEnvironment,
  type GeoFailure,
} from "@/lib/geolocation";
import {
  CREATURES,
  baseLoobCompanion,
  isStarterCompanion,
  normalizeCompanionIds,
  type CompanionData,
} from "@/lib/companions";
import SpaceIcon from "./SpaceIcon";
import CompanionManager, { type Companion as CompanionChoice } from "./CompanionManager";
import {
  loobricateTypeLabel,
  placesInCity,
  isInCity,
  type MapLoobricate,
} from "@/lib/map/loobricates";
import { useLoobricateUnlocks } from "@/lib/map/useLoobricateUnlocks";
import { clampSpawnPill } from "@/lib/map/spawnPlate";
import { resolveWildCompanionIds, wildDayKey } from "@/lib/map/wildCompanion";
import { fallbackMapCentre, validPoint } from "@/lib/mapFallback";
import { framePlaces } from "@/lib/map/framing";

// No hard-coded fallback city and no cached start position: the map always
// opens in a neutral world view and only moves once THIS visit gets a fresh
// real fix. A cached fix from an earlier visit can be another city (or stale
// for any other reason), so it must never decide where the map opens.
const WORLD_CENTER: [number, number] = [15, 25];
const WORLD_ZOOM = 1.6;
// After this long without a fix, the HUD stops claiming to be finding you.
const LOCATE_WATCHDOG_MS = 12000;

// OpenFreeMap hosts free, keyless vector tiles of OpenStreetMap data.
const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/dark";

// How close you must get to a wild companion to unlock them.
const WILD_UNLOCK_RADIUS_M = 90;
// Roamers live a real walk away from the place you first opened the Map.
const ROAM_MIN_M = 240;
const ROAM_SPREAD_M = 360;
const ROAM_MAX_DISCOVERY_M = 25000; // beyond this a spawn point is "in another region"

type UserLocation = {
  lat: number;
  lng: number;
  accuracy?: number;
};

type Anchor = { lat: number; lng: number };

type Spawn = {
  companion: CompanionData;
  lat: number;
  lng: number;
  roaming: boolean;
  /** Within unlocking range right now. */
  inRange: boolean;
  /** Distance you need to be within to unlock. */
  unlockRadius: number;
  distanceM: number;
};

// Loobricate landmarks: every saved place stands on the map at its real
// coordinates, like a landmark on any other map. Pan away and it stays where
// it really is (off screen if it has to be); nothing nudges, clamps or drags a
// place toward the person. Tapping one opens its card, and the card's first
// action is to get directions there.

// Guests get a stable per-device key so their daily wild-companion roll is the
// same all day, the way a signed-in account's userId is.
const GUEST_KEY_STORAGE = "loobMapGuestKey";

// Landmark map layers. The block's height is the matched building's own
// height plus a lift so it reads as the highlighted block, and a little more
// while its card is open. Everything scales up from the ground between zoom
// 13 and 14.4, in step with the map's own extruded buildings.
const LANDMARK_FULL_HEIGHT: any = [
  "max",
  18,
  ["+", ["coalesce", ["get", "height"], 12], ["case", ["==", ["get", "selected"], 1], 16, 6]],
];
const LANDMARK_BODY_HEIGHT: any = [
  "interpolate",
  ["linear"],
  ["zoom"],
  13,
  0,
  14.4,
  LANDMARK_FULL_HEIGHT,
];
// MapLibre allows a single zoom-driven expression per paint property, so the
// crown's top (body + cap thickness) has to live inside one interpolate
// rather than adding two zoom expressions together.
const LANDMARK_CROWN_TOP_HEIGHT: any = [
  "interpolate",
  ["linear"],
  ["zoom"],
  13,
  0,
  14.4,
  [
    "+",
    LANDMARK_FULL_HEIGHT,
    ["case", ["==", ["get", "selected"], 1], 3.2, 2.4],
  ],
];
const LANDMARK_BODY_COLOR: any = [
  "case",
  ["==", ["get", "selected"], 1],
  "#ffdbe2",
  ["==", ["get", "unlocked"], 1],
  "#ffc857",
  "#ef7e95",
];
const LANDMARK_CROWN_COLOR: any = [
  "case",
  ["==", ["get", "selected"], 1],
  "#fff7e4",
  ["==", ["get", "unlocked"], 1],
  "#fff0b0",
  "#ffc2ce",
];
const LANDMARK_TEXT_COLOR: any = [
  "case",
  ["==", ["get", "selected"], 1],
  "#fff8ec",
  ["==", ["get", "unlocked"], 1],
  "#b6ffd8",
  "#ffd7df",
];
const LANDMARK_TEXT_FIELD: any = ["concat", ["get", "name"], "\n", ["get", "status"]];
const LANDMARK_PIN_ICON: any = [
  "concat",
  "loob-pixel-",
  ["get", "iconKey"],
  "-",
  ["case", ["==", ["get", "unlocked"], 1], "u", "l"],
  "-",
  ["case", ["==", ["get", "selected"], 1], "s", "n"],
];

const EARTH_R = 6371000;

function haversine(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.sqrt(s));
}

// Destination point given bearing (deg) and distance (m).
function destPoint(lat: number, lng: number, bearing: number, distM: number): [number, number] {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const δ = distM / EARTH_R;
  const θ = toRad(bearing);
  const φ1 = toRad(lat);
  const λ1 = toRad(lng);
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 =
    λ1 +
    Math.atan2(
      Math.sin(θ) * Math.sin(δ) * Math.cos(φ1),
      Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2)
    );
  return [toDeg(λ2), toDeg(φ2)]; // [lng, lat]
}

function ringAround(lat: number, lng: number, radiusM: number, steps = 48) {
  const coords: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const [pLng, pLat] = destPoint(lat, lng, (360 * i) / steps, radiusM);
    coords.push([pLng, pLat]);
  }
  return { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [coords] } };
}

function formatDist(m: number): string {
  if (m < 1000) return `${Math.round(m)} m`;
  if (m < 100000) return `${(m / 1000).toFixed(1)} km`;
  return `${Math.round(m / 1000)} km`;
}

// Deterministic roam offset so each companion has a stable personal spot.
function roamSeed(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
}

// Compass helpers. Device headings are clockwise degrees from north (0 = N).
const CARDINALS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
function cardinalLabel(deg: number): string {
  return CARDINALS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

// ---- Look-around camera ----
// The explorer stays pinned at the centre of the view. There is no map pan:
// dragging turns and tilts the world around the explorer (Pokémon-GO style),
// pinch / wheel / +/- only zoom, and every camera change keeps the centre on
// the explorer's real coordinates.
const MIN_PITCH = 0;
const MAX_PITCH = 78;
const LOOK_BEARING_PER_PX = 0.34; // horizontal drag -> turn around the explorer
const LOOK_PITCH_PER_PX = 0.22; // vertical drag -> tilt up toward the horizon

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function normalizeBearing(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function bearingBetween(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const φ1 = toRad(aLat);
  const φ2 = toRad(bLat);
  const Δλ = toRad(bLng - aLng);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return normalizeBearing((Math.atan2(y, x) * 180) / Math.PI);
}

/**
 * One-finger / left-mouse drag changes the view angle around the user, never
 * the centre point. MapLibre's own pan handlers stay disabled; two-finger
 * pinch still goes through MapLibre (configured to zoom around the centre).
 */
function installLookControls(
  map: MlMap,
  container: HTMLElement,
  getUser: () => UserLocation | null
): () => void {
  const canvas = map.getCanvasContainer();
  const activePointers = new Set<number>();

  type LookDrag = {
    id: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastBearing: number;
    lastPitch: number;
    lastMoveAt: number;
    vBearing: number;
    vPitch: number;
    moved: boolean;
  };
  let drag: LookDrag | null = null;
  let inertiaFrame: number | null = null;
  let suppressClickTimer: number | null = null;

  const stopInertia = () => {
    if (inertiaFrame != null) cancelAnimationFrame(inertiaFrame);
    inertiaFrame = null;
  };

  const applyLook = (bearing: number, pitch: number) => {
    const user = getUser();
    if (!user) return;
    map.jumpTo({
      center: [user.lng, user.lat],
      bearing: normalizeBearing(bearing),
      pitch: clamp(pitch, MIN_PITCH, MAX_PITCH),
    });
  };

  const isOwnUi = (target: EventTarget | null) =>
    target instanceof Element &&
    !!target.closest(
      ".maplibregl-marker, .maplibregl-popup, .maplibregl-ctrl, button, a, input, textarea, select"
    );

  const onPointerDown = (e: PointerEvent) => {
    activePointers.add(e.pointerId);
    if (activePointers.size > 1) {
      // A second finger starts a pinch: drop the single-finger look.
      stopInertia();
      drag = null;
      container.classList.remove("is-looking");
      return;
    }
    if (!getUser()) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.ctrlKey || e.metaKey) return;
    if (isOwnUi(e.target)) return;
    stopInertia();
    drag = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastBearing: map.getBearing(),
      lastPitch: map.getPitch(),
      lastMoveAt: performance.now(),
      vBearing: 0,
      vPitch: 0,
      moved: false,
    };
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (activePointers.size > 1) {
      drag = null;
      container.classList.remove("is-looking");
      return;
    }
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      container.classList.add("is-looking");
      // Swallow the synthetic click that can follow a drag on the map.
      const swallow = (ev: MouseEvent) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      canvas.addEventListener("click", swallow, { capture: true, once: true });
      if (suppressClickTimer != null) window.clearTimeout(suppressClickTimer);
      suppressClickTimer = window.setTimeout(() => {
        canvas.removeEventListener("click", swallow, true);
        suppressClickTimer = null;
      }, 120);
    }
    const now = performance.now();
    const dt = Math.max(1, now - drag.lastMoveAt);
    const nextBearing = drag.lastBearing - (e.clientX - drag.lastX) * LOOK_BEARING_PER_PX;
    const nextPitch = clamp(
      drag.lastPitch - (e.clientY - drag.lastY) * LOOK_PITCH_PER_PX,
      MIN_PITCH,
      MAX_PITCH
    );
    const instantVb = (nextBearing - drag.lastBearing) / dt;
    const instantVp = (nextPitch - drag.lastPitch) / dt;
    // Light smoothing keeps a flick from feeling twitchy.
    drag.vBearing = drag.vBearing * 0.45 + instantVb * 0.55;
    drag.vPitch = drag.vPitch * 0.45 + instantVp * 0.55;
    drag.lastBearing = nextBearing;
    drag.lastPitch = nextPitch;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.lastMoveAt = now;
    applyLook(nextBearing, nextPitch);
  };

  const endDrag = (e: PointerEvent, allowInertia: boolean) => {
    activePointers.delete(e.pointerId);
    if (!drag || e.pointerId !== drag.id) return;
    const finished = drag;
    drag = null;
    container.classList.remove("is-looking");
    if (!allowInertia || !finished.moved || !getUser()) return;
    // If the finger paused before lifting, do not fling.
    if (performance.now() - finished.lastMoveAt > 90) return;
    let vBearing = clamp(finished.vBearing, -0.32, 0.32);
    let vPitch = clamp(finished.vPitch, -0.16, 0.16);
    if (Math.abs(vBearing) < 0.025 && Math.abs(vPitch) < 0.012) return;
    let bearing = finished.lastBearing;
    let pitch = finished.lastPitch;
    let last = performance.now();
    stopInertia();
    const tick = (now: number) => {
      const dt = Math.min(32, now - last);
      last = now;
      bearing += vBearing * dt;
      pitch = clamp(pitch + vPitch * dt, MIN_PITCH, MAX_PITCH);
      applyLook(bearing, pitch);
      const decay = Math.exp(-0.011 * dt);
      vBearing *= decay;
      vPitch *= decay;
      if (Math.abs(vBearing) > 0.004 || Math.abs(vPitch) > 0.002) {
        inertiaFrame = requestAnimationFrame(tick);
      } else {
        inertiaFrame = null;
      }
    };
    inertiaFrame = requestAnimationFrame(tick);
  };

  const onPointerUp = (e: PointerEvent) => endDrag(e, true);
  const onPointerCancel = (e: PointerEvent) => endDrag(e, false);

  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerCancel);

  return () => {
    stopInertia();
    if (suppressClickTimer != null) window.clearTimeout(suppressClickTimer);
    container.classList.remove("is-looking");
    canvas.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerCancel);
  };
}

// The "which way am I looking" fan drawn around the pin: apex at the centre,
// pointing up (= north at rotation 0), a 52° wedge with a soft radial fade —
// the same language as the blue beam in Google Maps, in Loob coral.
const FACING_BEAM_SVG = `
  <svg class="loobmap-beam__cone" viewBox="0 0 240 240" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="loobmap-beam-grad" cx="120" cy="120" r="112" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#ffd7db" stop-opacity="0.92" />
        <stop offset="0.4" stop-color="#ff9aa4" stop-opacity="0.46" />
        <stop offset="1" stop-color="#ff8a94" stop-opacity="0" />
      </radialGradient>
    </defs>
    <path d="M120 120 L70.9 19.3 A112 112 0 0 1 169.1 19.3 Z" fill="url(#loobmap-beam-grad)" />
  </svg>`;

export default function LoobCompanionMap({
  focusPlace,
  onOpenPlace,
}: {
  focusPlace?: { id: string; nonce: number } | null;
  /**
   * Open a place's own page (/place/ID). The shell owns the page, so the map
   * no longer renders a second, shorter copy of it.
   */
  onOpenPlace?: (id: string) => void;
} = {}) {
  const { activeCompanion, setActiveCompanion, discoveredCompanions, unlockCompanion, user } =
    useGlobalState();

  // The explorer's look (edited in Profile → Your avatar). Normalised so a
  // missing/legacy record still renders the default figure.
  const avatar = useMemo(() => normalizeAvatar(user?.avatar), [user?.avatar]);

  // Resolve active companion: id string -> CompanionData. Before the starter
  // ritual the visitor only has the base Loob guide (which stays beside the
  // pin without pretending a particular creature was already chosen).
  const activeCreature = useMemo(
    () => CREATURES.find((c) => c.id === activeCompanion) ?? null,
    [activeCompanion]
  );
  const myCompanion: CompanionData = activeCreature ?? baseLoobCompanion;
  const hasStarter = !!activeCreature;
  const isStarter = activeCreature ? isStarterCompanion(activeCreature.id) : false;
  const unlockedIds = useMemo(() => {
    const ids = new Set<string>(normalizeCompanionIds(discoveredCompanions));
    if (activeCreature) ids.add(activeCreature.id);
    return ids;
  }, [discoveredCompanions, activeCreature]);

  // ---- Loobricate landmarks -------------------------------------------------
  const signedIn = Boolean(user && !user.isAnonymous && user.userId);
  const { unlocked: unlockedLoobricates } = useLoobricateUnlocks(signedIn);
  const [loobricates, setLoobricates] = useState<MapLoobricate[]>([]);
  const [loobricatesLoaded, setLoobricatesLoaded] = useState(false);
  const [selectedLoobricateId, setSelectedLoobricateId] = useState<string | null>(null);
  const [landmarkFootprints, setLandmarkFootprints] = useState<
    Record<string, LandmarkFootprint | null>
  >({});
  const [showCompanionManager, setShowCompanionManager] = useState(false);
  // A wild companion just unlocked: the same small spark toast a place gets,
  // shown over the map where the person is looking.
  const [companionCelebration, setCompanionCelebration] = useState<string | null>(null);
  const [slowLocate, setSlowLocate] = useState(false);
  const [personKey, setPersonKey] = useState("");

  // Every Loobricate with a real saved location comes from the public map feed.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/mapData", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data?.loobricates) ? data.loobricates : [];
        setLoobricates(
          list.filter(
            (item: any) =>
              item &&
              typeof item.id === "string" &&
              typeof item.latitude === "number" &&
              typeof item.longitude === "number"
          )
        );
      })
      .catch(() => {
        if (!cancelled) setLoobricates([]);
      })
      .finally(() => {
        if (!cancelled) setLoobricatesLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // A view with no live location still needs somewhere to stand: the first
  // saved place is the fallback centre, so the map always draws real streets.
  const savedPlaceView = useMemo(() => fallbackMapCentre(loobricates), [loobricates]);

  // Who you are for today's wild-companion roll: the account, or a stable
  // per-device guest key kept in localStorage.
  useEffect(() => {
    if (signedIn && user?.userId) {
      setPersonKey(user.userId);
      return;
    }
    try {
      let key = window.localStorage.getItem(GUEST_KEY_STORAGE);
      if (!key) {
        key = `guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
        window.localStorage.setItem(GUEST_KEY_STORAGE, key);
      }
      setPersonKey(key);
    } catch {
      setPersonKey("");
    }
  }, [signedIn, user?.userId]);

  // Start with no position. The map opens at WORLD_CENTER and only flies to
  // the user when this visit's geolocation returns a fresh fix.
  const [loc, setLoc] = useState<UserLocation | null>(null);
  // ONLY YOUR CITY: with a known location the map screen works with the
  // spaces inside CITY_RADIUS_M (40 km) of where you stand — pins, the Places
  // around you list, its unlocked count, framing and the nearest-place logic
  // all read this list. A space farther than that does not appear on the map
  // at all. With location off the list is every saved space, so the
  // look-around map of Berlin still shows the pins where they really are.
  const cityLoobricates = useMemo(
    () => placesInCity(loobricates, loc ? { lat: loc.lat, lng: loc.lng } : null),
    [loobricates, loc]
  );
  // The wild companions roam around the first real place you opened the Map,
  // so walking changes the distance between you and them.
  const [spawnAnchor, setSpawnAnchor] = useState<Anchor | null>(null);
  const anchorSetRef = useRef(false);
  const locRef = useRef<UserLocation | null>(loc);
  locRef.current = loc;
  const geoFlowRef = useRef<GeolocationFlow | null>(null);
  const geoEnvRef = useRef<GeoEnvironment | null>(null);
  const [locating, setLocating] = useState(false);
  const [locNote, setLocNote] = useState<string | null>(null);
  // The location prompt is a compact bar; its full wording opens on tap.
  const [askOpen, setAskOpen] = useState(false);
  // How tall the bottom HUD is right now, so the map controls can sit above it
  // instead of hiding behind a panel or a place card.
  const [bottomHudH, setBottomHudH] = useState(0);
  // "Places around you" starts as a one-line bar so the map stays visible;
  // tapping the bar opens the list.
  const [sheetOpen, setSheetOpen] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [inviteNote, setInviteNote] = useState<string | null>(null);
  // Which way you are facing: compass heading (deg from north) or the HUD label.
  const [facing, setFacing] = useState<string | null>(null);
  const [compassEnabled, setCompassEnabled] = useState(false);

  // A slow location fix gets a word of explanation instead of silence.
  useEffect(() => {
    if (!locating) {
      setSlowLocate(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowLocate(true), 6000);
    return () => window.clearTimeout(timer);
  }, [locating]);

  // The HUD must never say "Finding you…" forever. If the browser prompt was
  // ignored or the fix never arrives, drop back to the explanation card with
  // the timeout copy; a late fix still lands and flips the HUD to "You are here".
  useEffect(() => {
    if (!locating) return;
    const timer = window.setTimeout(() => {
      setLocating(false);
      setLocNote(
        (prev) =>
          prev ??
          locationFailureMessage(
            "timeout",
            geoEnvRef.current ?? currentGeoEnvironment()
          )
      );
    }, LOCATE_WATCHDOG_MS);
    return () => window.clearTimeout(timer);
  }, [locating]);

  // Open on the saved places when there is no fix, unless a place was chosen.
  // The camera is framed so the nearest saved places sit in the part of the map
  // the header and the bottom panel leave visible, rather than under them.
  const homeAppliedRef = useRef(false);
  useEffect(() => {
    if (homeAppliedRef.current || locRef.current || loc) return;
    if (focusPlace?.id) return;
    const m = mapRef.current;
    if (!m || !mapReady || !savedPlaceView) return;

    const apply = () => {
      if (homeAppliedRef.current || locRef.current) return;
      const box = m.getContainer();
      const width = box.clientWidth || 0;
      const height = box.clientHeight || 0;
      // The map can mount before it has a size; wait for the layout.
      if (width < 60 || height < 60) return;
      const host = box.parentElement;
      const boxRect = box.getBoundingClientRect();
      const bottomHud = host?.querySelector(".loobmap-hud--bottom");
      const bottomRect = bottomHud?.getBoundingClientRect();
      // The bottom panel sets how much map is visible, so wait for it too.
      if (!bottomRect || bottomRect.height < 40) return;
      homeAppliedRef.current = true;
      let top = 96;
      let bottom = 220;
      if (host) {
        const topHud = host.querySelector(".loobmap-hud--top");
        if (topHud) {
          const tr = topHud.getBoundingClientRect();
          if (tr.height > 0) top = Math.max(top, Math.ceil(tr.bottom - boxRect.top) + 28);
        }
        bottom = Math.max(bottom, Math.ceil(boxRect.bottom - bottomRect.top) + 28);
      }
      const frame = framePlaces(cityLoobricates, {
        anchor: savedPlaceView,
        viewport: { width, height },
        insets: { top, right: 20, bottom, left: 20 },
        maxPlaces: 6,
        maxKm: 50,
        minZoom: 11.5,
        maxZoom: 15.6,
      });
      m.jumpTo({
        center: frame ? [frame.lng, frame.lat] : [savedPlaceView.lng, savedPlaceView.lat],
        zoom: frame ? frame.zoom : 13.2,
        pitch: 0,
        bearing: 0,
      });
    };

    apply();
    if (homeAppliedRef.current) return;
    // Not laid out yet: try again on the next frames, on a resize and shortly
    // after, then stop.
    const timers = [120, 400, 900].map((ms) => window.setTimeout(apply, ms));
    m.once("resize", apply);
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      m.off("resize", apply);
    };
  }, [loc, mapReady, savedPlaceView, focusPlace?.id, cityLoobricates]);

  const compassHeadingRef = useRef<number | null>(null);
  const gpsHeadingRef = useRef<number | null>(null);
  const facingRef = useRef<string | null>(null);
  const beamMarkerRef = useRef<Marker | null>(null);

  // Street-level camera: pitched down toward the horizon with a slight
  // bearing so extruded buildings read as a city around your feet. Start very
  // close so facades and the street fill the frame, and only step back
  // slightly on short viewports where the HUD covers a larger share of the map.
  const camera = useMemo(() => {
    const isShort = typeof window !== "undefined" && window.innerHeight < 560;
    return isShort
      ? { zoom: 18.2, pitch: 46, bearing: -16 }
      : { zoom: 18.2, pitch: 58, bearing: -20 };
  }, []);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MlMap | null>(null);
  const userMarkerRef = useRef<Marker | null>(null);
  const companionMarkerRef = useRef<Marker | null>(null);
  const spawnMarkersRef = useRef<Record<string, Marker>>({});
  const spawnsRef = useRef<Spawn[]>([]);
  const actionRef = useRef({
    setActiveCompanion,
    unlockCompanion,
    activeId: myCompanion.id,
    unlockedIds,
  });
  actionRef.current = { setActiveCompanion, unlockCompanion, activeId: myCompanion.id, unlockedIds };

  // Point the facing cone (and the "facing NE" read-out) at the live heading.
  // The device compass wins over the GPS travel bearing because it also works
  // while standing still.
  const applyHeading = useCallback(() => {
    const raw = compassHeadingRef.current ?? gpsHeadingRef.current;
    const beam = beamMarkerRef.current;
    if (raw == null) {
      beam?.getElement().classList.remove("has-heading");
      return;
    }
    const deg = ((raw % 360) + 360) % 360;
    if (beam) {
      beam.getElement().classList.add("has-heading");
      // Map-aligned marker: MapLibre subtracts the map bearing for us, so the
      // fan stays pointing at the true compass direction even if the map is rotated.
      beam.setRotation(deg);
    }
    const label = cardinalLabel(deg);
    if (facingRef.current !== label) {
      facingRef.current = label;
      setFacing(label);
    }
  }, []);

  const applyPosition = useCallback(
    (pos: GeolocationPosition) => {
      const next: UserLocation = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
      };
      const isFirstFix = locRef.current === null;
      locRef.current = next;
      setLoc(next);
      // GPS only reports a heading while you are moving; keep it as a fallback
      // for the facing cone when no compass is available.
      const gpsHeading = pos.coords.heading;
      if (typeof gpsHeading === "number" && Number.isFinite(gpsHeading) && gpsHeading >= 0) {
        gpsHeadingRef.current = gpsHeading;
        applyHeading();
      }
      // The first real position becomes the neighbourhood where wild
      // companions settle. Later GPS updates only move *you*.
      if (!anchorSetRef.current) {
        anchorSetRef.current = true;
        setSpawnAnchor({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      }
      // The camera is tethered to the explorer: the first fix picks the street
      // level frame, later GPS updates follow the explorer without resetting
      // whichever way they have turned or tilted the view.
      const m = mapRef.current;
      if (m) {
        if (isFirstFix) {
          m.jumpTo({
            center: [next.lng, next.lat],
            zoom: camera.zoom,
            pitch: camera.pitch,
            bearing: camera.bearing,
          });
        } else {
          m.jumpTo({ center: [next.lng, next.lat] });
        }
      }
    },
    [camera, applyHeading]
  );

  const noteLocationFailure = useCallback((issue: GeoFailure) => {
    const env = geoEnvRef.current ?? currentGeoEnvironment();
    geoEnvRef.current = env;
    setLocNote(locationFailureMessage(issue, env));
  }, []);

  const locate = useCallback(() => {
    setLocNote(null);
    const env = currentGeoEnvironment();
    geoEnvRef.current = env;
    if (!env.secure) {
      setLocating(false);
      setLocNote(locationFailureMessage("insecure", env));
      return;
    }
    if (!env.hasGeolocation) {
      setLocating(false);
      setLocNote(locationFailureMessage("unsupported", env));
      return;
    }
    if (!geoFlowRef.current) {
      geoFlowRef.current = new GeolocationFlow(navigator.geolocation, {
        onPosition: (pos) => {
          setLocNote(null);
          applyPosition(pos);
        },
        onFailure: noteLocationFailure,
        onLocatingChange: setLocating,
      });
    }
    geoFlowRef.current.locate();
  }, [applyPosition, noteLocationFailure]);

  // Explain why before the browser asks: only locate on its own when the
  // browser already remembers permission for this site. First-timers read the
  // "Turn on location" card and tap Use my location, so the permission prompt
  // only ever appears after the reason is on screen.
  useEffect(() => {
    let cancelled = false;
    const start = async () => {
      if (await hasGrantedLocationPermission()) {
        if (!cancelled) locate();
      }
    };
    void start();
    return () => {
      cancelled = true;
      geoFlowRef.current?.dispose();
      geoFlowRef.current = null;
    };
  }, [locate]);

  // Compass (device orientation). Android/desktop can subscribe straight away;
  // iOS 13+ only grants motion access from a user gesture, so the Locate
  // button asks for it as well.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const DOE = (
      window as unknown as { DeviceOrientationEvent?: { requestPermission?: unknown } }
    ).DeviceOrientationEvent;
    if (!DOE) return;
    if (typeof DOE.requestPermission !== "function") setCompassEnabled(true);
  }, []);

  const requestCompass = useCallback(async () => {
    const DOE = (
      window as unknown as {
        DeviceOrientationEvent?: { requestPermission?: () => Promise<"granted" | "denied"> };
      }
    ).DeviceOrientationEvent;
    if (!DOE?.requestPermission) return;
    try {
      const result = await DOE.requestPermission();
      if (result === "granted") setCompassEnabled(true);
    } catch {
      // Not a user gesture, or the browser refuses: the beam simply stays off.
    }
  }, []);

  useEffect(() => {
    if (!compassEnabled || typeof window === "undefined") return;

    const onOrientation = (event: Event) => {
      const e = event as DeviceOrientationEvent & {
        webkitCompassHeading?: number;
        webkitCompassAccuracy?: number;
        absolute?: boolean;
      };
      let raw: number | null = null;
      if (
        typeof e.webkitCompassHeading === "number" &&
        Number.isFinite(e.webkitCompassHeading) &&
        (typeof e.webkitCompassAccuracy !== "number" || e.webkitCompassAccuracy >= 0)
      ) {
        // iOS Safari: heading directly in clockwise degrees from north.
        raw = e.webkitCompassHeading;
      } else if (e.absolute === true && typeof e.alpha === "number" && Number.isFinite(e.alpha)) {
        // Android's deviceorientationabsolute reports alpha counter-clockwise
        // from north (0 = north, 270 = east), so the heading is 360 - alpha.
        raw = (360 - e.alpha + 360) % 360;
      }
      if (raw == null) return;
      const prev = compassHeadingRef.current;
      if (prev == null) {
        compassHeadingRef.current = raw;
      } else {
        // Low-pass filter across the 0°/360° seam: phone compasses are noisy.
        const delta = ((((raw - prev) % 360) + 540) % 360) - 180;
        compassHeadingRef.current = (((prev + delta * 0.35) % 360) + 360) % 360;
      }
      applyHeading();
    };

    window.addEventListener("deviceorientationabsolute", onOrientation, true);
    window.addEventListener("deviceorientation", onOrientation, true);
    return () => {
      window.removeEventListener("deviceorientationabsolute", onOrientation, true);
      window.removeEventListener("deviceorientation", onOrientation, true);
    };
  }, [compassEnabled, applyHeading]);

  // Init the map.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const container = containerRef.current;
    // A GPS fix can arrive before this effect runs (cached fix, fast mock):
    // prefer the ref so the very first frame already looks at the explorer.
    const startLoc = locRef.current ?? loc;
    const startRing = startLoc
      ? ringAround(startLoc.lat, startLoc.lng, 400)
      : { type: "FeatureCollection" as const, features: [] };
    const map = new maplibregl.Map({
      container,
      style: MAP_STYLE_URL,
      center: startLoc ? [startLoc.lng, startLoc.lat] : WORLD_CENTER,
      zoom: startLoc ? camera.zoom : WORLD_ZOOM,
      pitch: startLoc ? camera.pitch : 0,
      bearing: startLoc ? camera.bearing : 0,
      attributionControl: false,
      minPitch: MIN_PITCH,
      maxPitch: MAX_PITCH,
      antialias: true,
      // No free panning: the explorer is always the centre of the camera.
      dragPan: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      doubleClickZoom: false,
      boxZoom: false,
      // Zooming always pivots on the explorer in the middle of the screen.
      scrollZoom: { around: "center" },
      touchZoomRotate: { around: "center" },
    });
    mapRef.current = map;
    // Turn off MapLibre's own pan/rotate handlers for good; the look gesture
    // in installLookControls is the only thing that changes bearing and pitch.
    map.dragPan.disable();
    map.dragRotate.disable();
    map.touchPitch.disable();
    map.touchZoomRotate.enable({ around: "center" });
    map.touchZoomRotate.disableRotation();
    map.scrollZoom.enable({ around: "center" });
    map.doubleClickZoom.disable();
    map.boxZoom.disable();
    map.keyboard.disable();
    // Hard tether: any programme or browser-driven move snaps back to the
    // explorer so the map can never drift away from the character.
    map.on("move", () => {
      const user = locRef.current;
      if (!user) return;
      const center = map.getCenter();
      if (Math.abs(center.lng - user.lng) > 1e-7 || Math.abs(center.lat - user.lat) > 1e-7) {
        map.jumpTo({ center: [user.lng, user.lat] });
      }
    });
    const uninstallLook = installLookControls(map, container, () => locRef.current);
    map.on("error", (event) => {
      // Keep the HUD usable even if a tile host hiccups; don't crash the map.
      console.warn("[loobmap] map error", event?.error ?? event);
    });
    // Map credit is rendered once as a small corner line in the component
    // (see .loobmap-mapcredit) so it stays one fixed, compact credit instead of
    // MapLibre's auto-expanded block on phones.
    // Zoom pill; the compass appears because drag now turns the view.
    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), "bottom-right");
    map.on("load", () => {
      // If a fix landed while tiles were loading, make sure the explorer is centred.
      const user = locRef.current;
      if (user) map.jumpTo({ center: [user.lng, user.lat] });
      // ----- Street-level 3D -----
      // The dark vector style draws `building` as a flat fill. Swap it for
      // extruded volumes driven by OpenMapTiles' render_height so the city
      // rises off the map at pitch — same keyless tiles, no extra source.
      const style = map.getStyle();
      const firstSymbolId = style?.layers?.find((l) => l.type === "symbol")?.id;
      if (map.getLayer("building")) {
        map.setLayoutProperty("building", "visibility", "none");
      }
      if (map.getSource("openmaptiles") && !map.getLayer("loobmap-buildings-3d")) {
        const heightExpr = ["coalesce", ["get", "render_height"], ["get", "height"], 8] as unknown as number;
        const baseExpr = ["coalesce", ["get", "render_min_height"], 0] as unknown as number;
        map.addLayer(
          {
            id: "loobmap-buildings-3d",
            type: "fill-extrusion",
            source: "openmaptiles",
            "source-layer": "building",
            minzoom: 13,
            paint: {
              // Violet-night palette: low blocks sit dark, towers catch Loob coral glow.
              "fill-extrusion-color": [
                "interpolate",
                ["linear"],
                ["coalesce", ["get", "render_height"], ["get", "height"], 8],
                0, "#1a1c33",
                12, "#232647",
                35, "#2e2c5c",
                80, "#3f3478",
                200, "#5a3d8f",
              ],
              "fill-extrusion-height": [
                "interpolate", ["linear"], ["zoom"],
                13, 0,
                14.4, heightExpr,
              ],
              "fill-extrusion-base": [
                "interpolate", ["linear"], ["zoom"],
                13, 0,
                14.4, baseExpr,
              ],
              "fill-extrusion-opacity": 0.93,
              "fill-extrusion-vertical-gradient": true,
            },
          } as maplibregl.AddLayerObject,
          firstSymbolId
        );
      }
      // Warm dusk sky behind the skyline.
      if (!map.getLayer("loobmap-sky")) {
        try {
          map.addLayer({
            id: "loobmap-sky",
            type: "sky",
            paint: {
              "sky-color": "#12142b",
              "sky-horizon-blend": 0.6,
              "horizon-color": "#43285c",
              "horizon-fog-blend": 0.55,
              "sky-atmosphere-color": "#ff9aa4",
              "sky-atmosphere-halo-color": "#ffc857",
              "sky-atmosphere-sun": [0, 0],
              "sky-atmosphere-sun-intensity": 0,
            },
          } as unknown as maplibregl.AddLayerObject);
        } catch {
          // Older renderers without sky layers still get the extruded city.
        }
      }
      // Soft "walk zone" ring around the user (~400 m), empty until a real fix.
      map.addSource("walk-zone", { type: "geojson", data: startRing });
      map.addLayer({
        id: "walk-zone-fill",
        type: "fill",
        source: "walk-zone",
        paint: { "fill-color": "#ff9ec4", "fill-opacity": 0.07 },
      });
      map.addLayer({
        id: "walk-zone-line",
        type: "line",
        source: "walk-zone",
        paint: { "line-color": "#ffc4d6", "line-opacity": 0.55, "line-width": 1.5, "line-dasharray": [2, 2] },
      });
      setMapReady(true);
    });
    return () => {
      uninstallLook();
      spawnMarkersRef.current = {};
      userMarkerRef.current = null;
      beamMarkerRef.current = null;
      companionMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
    // Map created once; location updates move the markers instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Move the walk-zone ring when the user moves / geolocation resolves.
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !m.isStyleLoaded() || !loc) return;
    const src = m.getSource("walk-zone") as maplibregl.GeoJSONSource | undefined;
    if (src) src.setData(ringAround(loc.lat, loc.lng, 400));
  }, [loc, mapReady]);

  // User pin + floating companion.
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !mapReady || !loc) return;

    // Facing cone first so it sits underneath the pin in the marker pane.
    if (!beamMarkerRef.current) {
      const beamEl = document.createElement("div");
      beamEl.className = "loobmap-beam";
      beamEl.setAttribute("aria-hidden", "true");
      beamEl.innerHTML = FACING_BEAM_SVG;
      beamMarkerRef.current = new maplibregl.Marker({
        element: beamEl,
        anchor: "center",
        rotationAlignment: "map",
        pitchAlignment: "map",
      })
        .setLngLat([loc.lng, loc.lat])
        .addTo(m);
    } else {
      beamMarkerRef.current.setLngLat([loc.lng, loc.lat]);
    }

    // The explorer: a little standing figure at the user's coordinates,
    // feet on the street, so the 3D city reads at human scale.
    const avatarKey = JSON.stringify(avatar);
    if (!userMarkerRef.current) {
      const el = document.createElement("div");
      el.className = "loobmap-avatar";
      el.innerHTML =
        '<span class="loobmap-avatar__shadow" aria-hidden="true"></span>' +
        '<span class="loobmap-avatar__figure" aria-hidden="true"></span>' +
        '<span class="loobmap-avatar__tag">You</span>';
      userMarkerRef.current = new maplibregl.Marker({ element: el, anchor: "bottom", offset: [0, 4] })
        .setLngLat([loc.lng, loc.lat])
        .addTo(m);
    } else {
      userMarkerRef.current.setLngLat([loc.lng, loc.lat]);
    }
    const markerEl = userMarkerRef.current.getElement();
    if (markerEl.dataset.avatarKey !== avatarKey) {
      markerEl.dataset.avatarKey = avatarKey;
      const fig = markerEl.querySelector(".loobmap-avatar__figure");
      if (fig) fig.innerHTML = avatarFigureMarkup(avatar);
    }
    applyHeading();

    if (!companionMarkerRef.current) {
      const el = document.createElement("div");
      el.className = "loobmap-companion";
      companionMarkerRef.current = new maplibregl.Marker({
        element: el,
        anchor: "bottom",
        offset: [52, -2], // standing right beside the explorer
      })
        .setLngLat([loc.lng, loc.lat])
        .addTo(m);
    } else {
      companionMarkerRef.current.setLngLat([loc.lng, loc.lat]);
    }
    const cel = companionMarkerRef.current.getElement();
    cel.innerHTML = "";
    cel.setAttribute("aria-label", `${myCompanion.name} is with you`);
    const img = document.createElement("img");
    img.src = myCompanion.icon;
    img.alt = myCompanion.name;
    img.className = "loobmap-companion__img";
    const plate = document.createElement("span");
    plate.className = "loobmap-companion__plate";
    plate.textContent = myCompanion.name;
    plate.style.setProperty("--accent", myCompanion.accent);
    const inner = document.createElement("div");
    inner.className = "loobmap-companion__inner";
    inner.append(img, plate);
    cel.append(inner);
    cel.onclick = (e) => {
      // Markers live inside the map's canvas container; without this the same
      // click bubbles to the map and its closeOnClick handler removes the popup.
      e.stopPropagation();
      const html = renderPopup(myCompanion, 0, true, true, false, 0);
      new maplibregl.Popup({ offset: [0, -44], className: "loobmap-popup", maxWidth: "280px", focusAfterOpen: false })
        .setLngLat([loc.lng, loc.lat])
        .setHTML(html)
        .addTo(m);
    };
  }, [loc, mapReady, myCompanion, applyHeading, avatar]);

  // Wild companions are rare: at most one, and only on about one day in five
  // for this person (stable all day). No companion at all on the other days.
  const wildIds = useMemo(
    () => (personKey ? resolveWildCompanionIds(wildDayKey(), personKey) : []),
    [personKey]
  );

  // One wild companion, anchored at its discoveryLocation when near it,
  // otherwise roaming a short walk from the anchor.
  const spawns: Spawn[] = useMemo(() => {
    if (!loc || !spawnAnchor) return [];
    const out: Spawn[] = [];
    for (const id of wildIds) {
      const c = CREATURES.find((item) => item.id === id);
      if (!c) continue;
      const seed = roamSeed(c.id);
      if (c.discoveryLocation) {
        const d = haversine(loc.lat, loc.lng, c.discoveryLocation.lat, c.discoveryLocation.lng);
        if (d <= ROAM_MAX_DISCOVERY_M) {
          const radius = c.discoveryLocation.radius || 120;
          out.push({
            companion: c,
            lat: c.discoveryLocation.lat,
            lng: c.discoveryLocation.lng,
            roaming: false,
            inRange: d <= radius,
            unlockRadius: radius,
            distanceM: d,
          });
          continue;
        }
      }
      const bearing = (seed % 24 + 360) % 360;
      const distM = ROAM_MIN_M + (seed % ROAM_SPREAD_M);
      const [sLng, sLat] = destPoint(spawnAnchor.lat, spawnAnchor.lng, bearing, distM);
      const distanceM = haversine(loc.lat, loc.lng, sLat, sLng);
      out.push({
        companion: c,
        lat: sLat,
        lng: sLng,
        roaming: true,
        inRange: distanceM <= WILD_UNLOCK_RADIUS_M,
        unlockRadius: WILD_UNLOCK_RADIUS_M,
        distanceM,
      });
    }
    return out;
  }, [loc, spawnAnchor, wildIds]);

  // Marker click handlers are bound once; read the latest spawn state from a ref
  // so moving / GPS updates don't leave a stale "in range" decision in the popup.
  useEffect(() => {
    spawnsRef.current = spawns;
  }, [spawns]);

  const showNote = useCallback((message: string) => {
    setInviteNote(message);
  }, []);

  const performSpawnAction = useCallback(
    async (spawn: Spawn, popup?: maplibregl.Popup) => {
      const { setActiveCompanion: setActive, unlockCompanion: unlock, activeId, unlockedIds: known } =
        actionRef.current;
      const companion = spawn.companion;
      if (companion.id === activeId) return;

      if (known.has(companion.id)) {
        try {
          await setActive(companion as unknown as Companion);
          showNote(`${companion.name} is walking with you`);
          popup?.remove();
        } catch (err) {
          showNote(err instanceof Error ? err.message : `Couldn't walk with ${companion.name}`);
        }
        return;
      }

      if (!spawn.inRange) {
        showNote(`Get within ${Math.round(spawn.unlockRadius)} m of ${companion.name} to unlock them`);
        return;
      }

      try {
        const unlocked = await unlock(companion as unknown as Companion);
        if (unlocked) {
          // One message, in the sheet footer (see the celebrate block in the
          // bottom HUD): no second floating toast over the places list.
          setCompanionCelebration(companion.name);
          popup?.remove();
        } else {
          showNote(`Couldn't unlock ${companion.name}. Try again`);
        }
      } catch (err) {
        showNote(err instanceof Error ? err.message : `Couldn't unlock ${companion.name}`);
      }
    },
    [showNote]
  );

  const performSpawnActionRef = useRef(performSpawnAction);
  performSpawnActionRef.current = performSpawnAction;

  // A wild companion's name pill hangs centred under its pin. Near the edge of
  // the map that slides it off the frame or under the zoom buttons, so the pill
  // is nudged sideways until it sits inside the map and clear of them.
  const placeSpawnPlates = useCallback(() => {
    const m = mapRef.current;
    if (!m) return;
    const container = m.getContainer();
    const box = container.getBoundingClientRect();
    const zoomEl = container.querySelector<HTMLElement>(".maplibregl-ctrl-bottom-right");
    const z = zoomEl ? zoomEl.getBoundingClientRect() : null;
    const zoom = z
      ? { x: z.left - box.left, y: z.top - box.top, w: z.width, h: z.height }
      : null;
    for (const marker of Object.values(spawnMarkersRef.current)) {
      const el = marker.getElement();
      const plate = el.querySelector<HTMLElement>(".loobmap-spawn__plate");
      if (!plate) continue;
      plate.style.transform = "";
      const pr = plate.getBoundingClientRect();
      if (!pr.width) continue;
      const dx = clampSpawnPill(
        { x: pr.left - box.left, y: pr.top - box.top, w: pr.width, h: pr.height },
        { width: box.width, height: box.height, zoom }
      );
      if (dx) plate.style.transform = `translateX(${dx}px)`;
    }
  }, []);

  // Render spawn markers (skip our own active companion — it walks with us).
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !mapReady) return;
    for (const [id, marker] of Object.entries(spawnMarkersRef.current)) {
      if (id === myCompanion.id || !spawns.some((s) => s.companion.id === id)) {
        marker.remove();
        delete spawnMarkersRef.current[id];
      }
    }
    for (const s of spawns) {
      if (s.companion.id === myCompanion.id) continue;
      let marker = spawnMarkersRef.current[s.companion.id];
      if (!marker) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "loobmap-spawn";
        el.style.setProperty("--accent", s.companion.accent);
        el.innerHTML = `<span class="loobmap-spawn__inner"><img src="${s.companion.icon}" alt="" class="loobmap-spawn__img" /><span class="loobmap-spawn__plate"></span></span>`;
        el.addEventListener("click", (e) => {
          // Stop the click reaching the map: MapLibre's closeOnClick would
          // otherwise remove the popup in the same event tick it was opened.
          e.stopPropagation();
          const current = spawnsRef.current.find((item) => item.companion.id === s.companion.id) ?? s;
          const { activeId, unlockedIds: known } = actionRef.current;
          const unlocked = known.has(current.companion.id);
          const html = renderPopup(
            current.companion,
            current.distanceM,
            current.companion.id === activeId,
            unlocked,
            current.inRange,
            current.unlockRadius
          );
          const popup = new maplibregl.Popup({
            offset: [0, -82],
            className: "loobmap-popup",
            maxWidth: "300px",
            focusAfterOpen: false,
          })
            .setLngLat([current.lng, current.lat])
            .setHTML(html)
            .addTo(m);
          const btn = popup.getElement()?.querySelector<HTMLButtonElement>("[data-spawn-action]");
          if (btn) {
            btn.addEventListener("click", () => {
              const latest = spawnsRef.current.find((item) => item.companion.id === s.companion.id) ?? current;
              void performSpawnActionRef.current(latest, popup);
            });
          }
        });
        marker = new maplibregl.Marker({ element: el, anchor: "bottom", offset: [0, 4] })
          .setLngLat([s.lng, s.lat])
          .addTo(m);
        spawnMarkersRef.current[s.companion.id] = marker;
      } else {
        marker.setLngLat([s.lng, s.lat]);
      }
      const el = marker.getElement();
      const unlocked = unlockedIds.has(s.companion.id);
      el.querySelector(".loobmap-spawn__plate")!.textContent = unlocked
        ? `${s.companion.name} · in your circle`
        : s.inRange
        ? `${s.companion.name} · within reach`
        : `${s.companion.name} · ${formatDist(s.distanceM)} away`;
      el.classList.toggle("loobmap-spawn--in-range", s.inRange && !unlocked);
      el.classList.toggle("loobmap-spawn--unlocked", unlocked);
      el.setAttribute(
        "aria-label",
        unlocked
          ? `${s.companion.name}, in your circle, ${formatDist(s.distanceM)} away`
          : s.inRange
          ? `${s.companion.name} is within reach. Tap to unlock`
          : `${s.companion.name} is ${formatDist(s.distanceM)} away`
      );
    }
    placeSpawnPlates();
  }, [spawns, mapReady, myCompanion.id, unlockedIds, placeSpawnPlates]);

  // Nearby list, closest first (own companion excluded).
  const nearby = useMemo(() => {
    return spawns
      .filter((s) => s.companion.id !== myCompanion.id)
      .sort((a, b) => a.distanceM - b.distanceM)
      .slice(0, 6);
  }, [spawns, myCompanion.id]);

  // Spaces around you: only the ones in your city (cityLoobricates), closest
  // first. Nothing beyond CITY_RADIUS_M is listed here.
  const placesNearby = useMemo(() => {
    const nearest = loc
      ? [...cityLoobricates].sort(
          (a, b) =>
            haversine(loc.lat, loc.lng, a.latitude, a.longitude) -
            haversine(loc.lat, loc.lng, b.latitude, b.longitude)
        )
      : [...cityLoobricates];
    return nearest.slice(0, 4);
  }, [cityLoobricates, loc]);

  // No spaces in your city: spots exist somewhere, but none within
  // CITY_RADIUS_M of where you stand. Warm panel instead of pins from afar.
  const noCitySpaces =
    Boolean(loc) && loobricatesLoaded && loobricates.length > 0 && cityLoobricates.length === 0;
  const wasNoCitySpaces = useRef(false);
  useEffect(() => {
    // Open the sheet the first time the explorer finds their city empty, so
    // the friendly panel is seen without hunting for it.
    if (noCitySpaces && !wasNoCitySpaces.current) setSheetOpen(true);
    wasNoCitySpaces.current = noCitySpaces;
  }, [noCitySpaces]);

  // "Show me on the map" from companion chat (or a ?view=Map&place= link):
  // select the place and bring it into view; the place card does the rest.
  // A space outside your city (beyond CITY_RADIUS_M) is never drawn far away:
  // its own page /place/ID opens instead.
  useEffect(() => {
    if (!focusPlace?.id || !loobricatesLoaded) return;
    const item = loobricates.find((l) => l.id === focusPlace.id);
    if (!item) return;
    const here = locRef.current;
    if (here && !isInCity(item, { lat: here.lat, lng: here.lng })) {
      if (onOpenPlace) {
        onOpenPlace(item.id);
      } else if (typeof window !== "undefined") {
        window.location.assign(`/place/${encodeURIComponent(item.id)}`);
      }
      return;
    }
    setSelectedLoobricateId(item.id);
    const m = mapRef.current;
    if (!m) return;
    const point = validPoint(item.longitude, item.latitude);
    // Saved coordinates can arrive as strings; a bad number would park the
    // camera on an empty ocean tile, so ignore it rather than go black.
    if (!point) return;
    if (locRef.current) lookToward(point.lat, point.lng);
    else m.jumpTo({ center: [point.lng, point.lat], zoom: 14.5, pitch: 0, bearing: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPlace?.id, focusPlace?.nonce, loobricatesLoaded, mapReady, loc]);

  // Turn the view toward a companion without ever moving the camera's centre
  // off the explorer. Zooms out just enough that the target is in frame above
  // the explorer, keeping whatever tilt the user has chosen.
  const lookToward = useCallback((lat: number, lng: number) => {
    const m = mapRef.current;
    const user = locRef.current;
    if (!m || !user) return;
    const distanceM = haversine(user.lat, user.lng, lat, lng);
    const heightPx = m.getContainer().clientHeight || 640;
    // Space between the explorer and the top HUD; the target lands there.
    const targetPx = Math.max(120, Math.min(210, heightPx * 0.24));
    const resolution = Math.max(distanceM / targetPx, 0.5);
    const metersPerPxAtZoom0 = 156543.03392 * Math.cos((user.lat * Math.PI) / 180);
    const fitZoom = Math.log2(metersPerPxAtZoom0 / resolution);
    const zoom = clamp(Math.min(m.getZoom(), fitZoom), 10.5, 17.8);
    m.easeTo({
      center: [user.lng, user.lat],
      bearing: bearingBetween(user.lat, user.lng, lat, lng),
      pitch: m.getPitch(),
      zoom,
      duration: 850,
      essential: true,
    });
  }, []);

  const handleNearbyAction = async (s: Spawn) => {
    const unlocked = unlockedIds.has(s.companion.id);
    if (unlocked) {
      await performSpawnAction(s);
      return;
    }
    if (s.inRange) {
      await performSpawnAction(s);
      return;
    }
    lookToward(s.lat, s.lng);
    showNote(`Turned toward ${s.companion.name}. Get within ${Math.round(s.unlockRadius)} m to unlock`);
  };

  useEffect(() => {
    if (!inviteNote) return;
    const timer = window.setTimeout(() => setInviteNote(null), 3600);
    return () => window.clearTimeout(timer);
  }, [inviteNote]);

  // Placement reads which places are unlocked, but useLoobricateUnlocks hands
  // back a fresh Set on every render: compare a stable key instead so the
  // placement callback only changes when the unlocked places really do.
  const unlockedKey = [...unlockedLoobricates].sort().join("|");

  // ---- Loobricate landmarks: real building footprints on the map ------------
  // Landmarks live inside the map: a pixel icon at a point source while the
  // map is far out, then a lit 3D block extruded from the matched building's
  // real footprint once the map's own 3D buildings rise. Because the map draws
  // them, they hold their ground exactly while you pan, rotate or tilt.
  const cityLoobricatesRef = useRef(cityLoobricates);
  cityLoobricatesRef.current = cityLoobricates;

  useEffect(() => {
    let cancelled = false;
    const places = cityLoobricates.filter(
      (item) => Number.isFinite(item.latitude) && Number.isFinite(item.longitude)
    );
    if (places.length === 0) {
      setLandmarkFootprints((prev) => (Object.keys(prev).length ? {} : prev));
      return;
    }
    void (async () => {
      const entries = await Promise.all(
        places.map(async (item) => {
          const footprint = await fetchLandmarkFootprint(
            item.id,
            item.longitude,
            item.latitude
          ).catch(() => null);
          return [item.id, footprint] as const;
        })
      );
      if (cancelled) return;
      setLandmarkFootprints((prev) => {
        let changed = Object.keys(prev).length !== entries.length;
        const next: Record<string, LandmarkFootprint | null> = {};
        for (const [id, footprint] of entries) {
          next[id] = footprint;
          const old = prev[id] ?? null;
          if (
            !old ||
            !footprint ||
            old.height !== footprint.height ||
            old.matched !== footprint.matched ||
            old.center[0] !== footprint.center[0] ||
            old.center[1] !== footprint.center[1]
          ) {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [cityLoobricates]);

  useEffect(() => {
    const m = mapRef.current;
    if (!m || !mapReady) return;

    for (const key of pixelIconKeys()) {
      for (const unlocked of [false, true]) {
        for (const selected of [false, true]) {
          const id = landmarkIconId(key, unlocked, selected);
          if (m.hasImage(id)) continue;
          const image = buildLandmarkIconImage(key, unlocked, selected);
          if (image) m.addImage(id, image);
        }
      }
    }

    const empty = { type: "FeatureCollection", features: [] } as any;
    if (!m.getSource("loobmap-landmark-blocks")) {
      m.addSource("loobmap-landmark-blocks", { type: "geojson", data: empty });
    }
    if (!m.getSource("loobmap-landmark-crowns")) {
      m.addSource("loobmap-landmark-crowns", { type: "geojson", data: empty });
    }
    if (!m.getSource("loobmap-landmark-points")) {
      m.addSource("loobmap-landmark-points", { type: "geojson", data: empty });
    }

    // Extrusions go at the top of the stack so basemap road lines never draw
    // across the landmark's roof. Pins and labels are added afterwards, above.
    if (!m.getLayer("loobmap-landmark-blocks")) {
      m.addLayer(
        {
          id: "loobmap-landmark-blocks",
          type: "fill-extrusion",
          source: "loobmap-landmark-blocks",
          minzoom: 13,
          paint: {
            "fill-extrusion-color": LANDMARK_BODY_COLOR,
            "fill-extrusion-height": LANDMARK_BODY_HEIGHT,
            "fill-extrusion-base": 0,
            "fill-extrusion-opacity": 0.94,
            "fill-extrusion-vertical-gradient": true,
          },
        } as any
      );
    }
    if (!m.getLayer("loobmap-landmark-crowns")) {
      m.addLayer(
        {
          id: "loobmap-landmark-crowns",
          type: "fill-extrusion",
          source: "loobmap-landmark-crowns",
          minzoom: 13,
          paint: {
            "fill-extrusion-color": LANDMARK_CROWN_COLOR,
            "fill-extrusion-height": LANDMARK_CROWN_TOP_HEIGHT,
            "fill-extrusion-base": LANDMARK_BODY_HEIGHT,
            "fill-extrusion-opacity": 0.97,
          },
        } as any
      );
    }
    if (!m.getLayer("loobmap-landmark-pins")) {
      m.addLayer({
        id: "loobmap-landmark-pins",
        type: "symbol",
        source: "loobmap-landmark-points",
        minzoom: 0,
        maxzoom: 14,
        layout: {
          "icon-image": LANDMARK_PIN_ICON,
          "icon-size": [
            "interpolate",
            ["linear"],
            ["zoom"],
            8,
            0.2,
            11,
            0.32,
            13,
            0.44,
            13.9,
            0.5,
          ],
          "icon-anchor": "bottom",
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
          "text-field": LANDMARK_TEXT_FIELD,
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 8, 8.5, 12, 10.5, 13.9, 11.5],
          "text-anchor": "top",
          "text-offset": [0, 0.35],
          "text-max-width": 9,
          "text-line-height": 1.15,
          "text-letter-spacing": 0.02,
          "text-allow-overlap": true,
          "text-ignore-placement": true,
        },
        paint: {
          "text-color": LANDMARK_TEXT_COLOR,
          "text-halo-color": "rgba(8, 9, 18, 0.92)",
          "text-halo-width": 1.5,
          "text-halo-blur": 0.3,
        },
      } as any);
    }
    if (!m.getLayer("loobmap-landmark-labels")) {
      m.addLayer({
        id: "loobmap-landmark-labels",
        type: "symbol",
        source: "loobmap-landmark-points",
        minzoom: 14,
        layout: {
          "text-field": LANDMARK_TEXT_FIELD,
          "text-font": ["Noto Sans Regular"],
          "text-size": 11.5,
          "text-anchor": "top",
          "text-offset": [0, 0.35],
          "text-max-width": 9,
          "text-line-height": 1.15,
          "text-letter-spacing": 0.02,
          "text-allow-overlap": true,
          "text-ignore-placement": true,
        },
        paint: {
          "text-color": LANDMARK_TEXT_COLOR,
          "text-halo-color": "rgba(8, 9, 18, 0.92)",
          "text-halo-width": 1.5,
          "text-halo-blur": 0.3,
        },
      } as any);
    }

    const layers = [
      "loobmap-landmark-blocks",
      "loobmap-landmark-crowns",
      "loobmap-landmark-pins",
      "loobmap-landmark-labels",
    ];
    const landmarkIdAt = (e: MapMouseEvent): string | null => {
      const live = layers.filter((layer) => Boolean(m.getLayer(layer)));
      if (live.length === 0) return null;
      const hits = m.queryRenderedFeatures(e.point, { layers: live });
      for (const hit of hits) {
        const id = hit.properties?.id;
        if (typeof id === "string" && id) return id;
      }
      return null;
    };
    const onClick = (e: MapMouseEvent) => {
      const id = landmarkIdAt(e);
      if (!id) return;
      const item = cityLoobricatesRef.current.find((place) => place.id === id);
      if (!item) return;
      setSelectedLoobricateId(item.id);
      // Without a fix there is no explorer to keep centred: the place is
      // already on screen, so the card alone answers the tap.
      if (locRef.current) lookToward(item.latitude, item.longitude);
    };
    const onEnter = () => {
      m.getCanvas().style.cursor = "pointer";
    };
    const onLeave = () => {
      m.getCanvas().style.cursor = "";
    };
    m.on("click", onClick);
    for (const layer of layers) {
      m.on("mouseenter", layer, onEnter);
      m.on("mouseleave", layer, onLeave);
    }
    return () => {
      m.off("click", onClick);
      for (const layer of layers) {
        m.off("mouseenter", layer, onEnter);
        m.off("mouseleave", layer, onLeave);
      }
      if (m.getCanvas().style.cursor === "pointer") m.getCanvas().style.cursor = "";
    };
  }, [mapReady, lookToward]);

  // Keep the map's landmark sources in step with selection, unlock state and
  // freshly matched footprints.
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !mapReady) return;
    const blocksSource = m.getSource("loobmap-landmark-blocks") as any;
    const crownsSource = m.getSource("loobmap-landmark-crowns") as any;
    const pointsSource = m.getSource("loobmap-landmark-points") as any;
    if (!blocksSource || !crownsSource || !pointsSource) return;

    const unlockedSet = new Set(unlockedKey ? unlockedKey.split("|") : []);
    const blocks: any[] = [];
    const crowns: any[] = [];
    const points: any[] = [];
    for (const item of cityLoobricates) {
      if (!Number.isFinite(item.latitude) || !Number.isFinite(item.longitude)) continue;
      const footprint = landmarkFootprints[item.id] ?? null;
      const unlocked = unlockedSet.has(item.id);
      const selected = selectedLoobricateId === item.id;
      const typeLabel = loobricateTypeLabel(item.type);
      const properties = {
        id: item.id,
        iconKey: pickSpaceIconKey(item.name, item.type),
        unlocked: unlocked ? 1 : 0,
        selected: selected ? 1 : 0,
        height: footprint?.height ?? 12,
        name: item.name,
        status: `${unlocked ? "Unlocked" : "Locked"} · ${typeLabel}`,
      };
      points.push({
        type: "Feature",
        properties,
        geometry: {
          type: "Point",
          coordinates: footprint ? footprint.center : [item.longitude, item.latitude],
        },
      });
      if (!footprint) continue;
      blocks.push({
        type: "Feature",
        properties,
        geometry: { type: "Polygon", coordinates: footprint.coordinates },
      });
      crowns.push({
        type: "Feature",
        properties,
        geometry: { type: "Polygon", coordinates: footprint.crownCoordinates },
      });
    }
    blocksSource.setData({ type: "FeatureCollection", features: blocks });
    crownsSource.setData({ type: "FeatureCollection", features: crowns });
    pointsSource.setData({ type: "FeatureCollection", features: points });
  }, [mapReady, cityLoobricates, landmarkFootprints, selectedLoobricateId, unlockedKey]);

  useEffect(() => {
    const m = mapRef.current;
    if (!m || !mapReady) return;
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        placeSpawnPlates();
      });
    };
    m.on("move", schedule);
    window.addEventListener("resize", schedule);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      m.off("move", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [mapReady, placeSpawnPlates]);

  const selectedLoobricate = useMemo(
    () =>
      selectedLoobricateId
        ? cityLoobricates.find((item) => item.id === selectedLoobricateId) ?? null
        : null,
    [selectedLoobricateId, cityLoobricates]
  );

  // The companion celebration fades like the place one does: long enough to
  // read its single line, since it now sits in the sheet instead of a toast.
  useEffect(() => {
    if (!companionCelebration) return;
    const timer = window.setTimeout(() => setCompanionCelebration(null), 3600);
    return () => window.clearTimeout(timer);
  }, [companionCelebration]);

  // An unlocked card opens the place's own page (/place/ID) through the shell.
  // One page, one address: the same page the Loobrary and chat links open.
  const openLoobricatePage = useCallback(
    (item: MapLoobricate) => {
      if (onOpenPlace) {
        onOpenPlace(item.id);
        return;
      }
      // No shell handler (map mounted on its own): fall back to a plain visit
      // to the page's own address.
      if (typeof window !== "undefined") {
        window.location.assign(`/place/${encodeURIComponent(item.id)}`);
      }
    },
    [onOpenPlace]
  );

  // "Start a Loobricate" switches to the Loobrary and opens its new-place form.
  // The shell handles the view change; the flag survives the mount so the
  // Loobrary opens the form once it is on screen.
  const startLoobricate = useCallback(() => {
    try {
      window.sessionStorage.setItem("loob:start-new-loobricate", "1");
    } catch {
      /* storage is optional */
    }
    window.dispatchEvent(new CustomEvent("loob:navigate", { detail: "Loobrary" }));
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent("loob:new-loobricate"));
    }, 350);
  }, []);

  // Locate doubles as the iOS compass permission gesture.
  const handleLocateClick = () => {
    void requestCompass();
    locate();
  };

  // Track the bottom HUD's height so the zoom/compass stack can be pushed up
  // above it: controls must never sit behind a panel or a place card.
  const bottomHudNode = useRef<HTMLDivElement | null>(null);
  const bottomHudObserver = useRef<ResizeObserver | null>(null);
  const setBottomHud = useCallback((node: HTMLDivElement | null) => {
    bottomHudObserver.current?.disconnect();
    bottomHudNode.current = node;
    if (!node) {
      setBottomHudH(0);
      return;
    }
    const measure = () => setBottomHudH(Math.ceil(node.getBoundingClientRect().height));
    measure();
    if (typeof ResizeObserver !== "undefined") {
      bottomHudObserver.current = new ResizeObserver(measure);
      bottomHudObserver.current.observe(node);
    }
  }, []);

  // Pick a companion to walk with: the same manager the chat uses, so the map
  // answers "who is with me" the same way the chat does.
  const handleCompanionSelect = useCallback(
    async (companion: CompanionChoice) => {
      try {
        await setActiveCompanion(companion);
      } catch (error) {
        console.error("LoobCompanionMap: Error setting active companion:", error);
      }
      setShowCompanionManager(false);
    },
    [setActiveCompanion]
  );

  // Directions: the door-to-door link Google Maps understands. This is the
  // first thing a locked place offers, because the way to unlock it is to go
  // there and scan the code.
  const directionsHref = (item: MapLoobricate) =>
    `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
      `${item.latitude},${item.longitude}`
    )}`;

  // "Scan to unlock" takes the person to the scanner, QR side first.
  const startPlaceScan = useCallback(() => {
    try {
      window.sessionStorage.setItem("loob:scan-for-unlock", "1");
    } catch {
      /* storage is optional */
    }
    window.dispatchEvent(new CustomEvent("loob:navigate", { detail: "NFCReader" }));
  }, []);

  // One card for a place, with or without a location fix: what it is, how far
  // it is, directions to it, and how a locked place is unlocked (scan its QR
  // code at the door, never by standing close enough).
  const renderPlaceCard = (item: MapLoobricate, here: UserLocation | null) => {
    const unlocked = unlockedLoobricates.has(item.id);
    const dist = here ? haversine(here.lat, here.lng, item.latitude, item.longitude) : null;
    return (
      <div className="loobmap-card loobmap-loobricate-card" role="dialog" aria-label={item.name}>
        <button
          type="button"
          className="loobmap-card__close"
          onClick={() => setSelectedLoobricateId(null)}
          aria-label="Close place card"
        >
          ×
        </button>
        <div className="loobmap-card__head">
          <SpaceIcon
            className="loobmap-card__icon"
            name={item.name}
            type={item.type}
            image={item.image}
            height={48}
          />
          <span className="loobmap-card__titles">
            <strong className="loobmap-card__name">{item.name}</strong>
            <small className="loobmap-card__type">
              {loobricateTypeLabel(item.type)}
              {item.locationLabel ? ` · ${item.locationLabel}` : ""}
            </small>
          </span>
        </div>
        <p className="loobmap-card__desc">
          {item.description || "A place someone made for their people."}
        </p>
        <div className="loobmap-card__meta">
          <span>{dist !== null ? `${formatDist(dist)} from you` : "Distance hidden"}</span>
          <span>{item.joinPolicy === "invite" ? "Invite to join" : "Open to join"}</span>
        </div>
        {unlocked ? (
          <div className="loobmap-card__done" role="status">
            <span aria-hidden="true">✓</span> Unlocked
          </div>
        ) : null}
        <div className="loobmap-card__actions">
          <a
            className="loobmap-card__cta"
            href={directionsHref(item)}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="place-directions"
          >
            Get directions
          </a>
          {unlocked ? (
            <button
              type="button"
              className="loobmap-card__ghost"
              onClick={() => void openLoobricatePage(item)}
            >
              Open {item.name}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="loobmap-card__ghost"
                onClick={startPlaceScan}
                data-testid="place-scan-unlock"
              >
                Scan to unlock
              </button>
              <button
                type="button"
                className="loobmap-card__ghost"
                onClick={() => void openLoobricatePage(item)}
              >
                Open {item.name}
              </button>
            </>
          )}
          {!here ? (
            <button
              type="button"
              className="loobmap-card__ghost"
              onClick={handleLocateClick}
              disabled={locating}
            >
              {locating ? "Finding you…" : "Use my location"}
            </button>
          ) : null}
        </div>
        {!unlocked ? (
          <small className="loobmap-card__hint">
            Locked places unlock when you scan the place&apos;s own QR code at the door.
            Unlocking is just for you; joining still follows the place&apos;s own rules.
          </small>
        ) : null}
      </div>
    );
  };

  return (
    <div
      className="loobmap-root"
      style={{ "--loobmap-bottom-hud": `${bottomHudH}px` } as React.CSSProperties}
    >
      <div ref={containerRef} className="loobmap-canvas" />

      <a
        className="loobmap-mapcredit"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
        aria-label="Map data from OpenStreetMap contributors"
      >
        Map data © OpenStreetMap contributors
      </a>

      {/* Top HUD: where you are + who walks with you */}
      <div className="loobmap-hud loobmap-hud--top">
        <div className="loobmap-chip loobmap-chip--you">
          <span className="loobmap-chip__you" aria-hidden="true">
            <AvatarFigure avatar={avatar} size={26} />
          </span>
          <span className={`loobmap-chip__pulse ${loc ? "is-live" : ""}`} />
          <span className="loobmap-chip__text">
            <strong>{locating ? "Finding you…" : loc ? "You are here" : locNote ? "Location needed" : "Turn on location"}</strong>
            <small>
              {loc
                ? facing
                  ? `Live GPS · facing ${facing}`
                  : "Live GPS"
                : locating
                  ? "Checking your location…"
                  : locNote ?? "Tap Use my location to start"}
            </small>
          </span>
        </div>
        <button
          type="button"
          className="loobmap-chip loobmap-chip--companion loobmap-chip--change"
          onClick={() => setShowCompanionManager(true)}
          aria-label={
            hasStarter
              ? `${myCompanion.name} is with you. Change companion`
              : "Choose who walks with you"
          }
          data-testid="map-change-companion"
        >
          <img src={myCompanion.icon} alt="" className="loobmap-chip__avatar" />
          <span className="loobmap-chip__text">
            <strong>{myCompanion.name}</strong>
            <small>
              {hasStarter
                ? isStarter
                  ? "Your first companion"
                  : `${myCompanion.role} · with you`
                : "Choose who walks with you"}
            </small>
          </span>
          <span className="loobmap-chip__change" aria-hidden="true">
            Change
          </span>
        </button>
      </div>

      {/* Locate button: only once there is a fix. Before that the bottom card's
          "Use my location" is the single call to action. */}
      {loc && (
        <button type="button" className="loobmap-locate" onClick={handleLocateClick} disabled={locating}>
          {locating ? "Locating…" : "Locate me"}
        </button>
      )}

      {/* Bottom sheet: Loobricates around you, then at most one wild companion */}
      {/* With location off, tapping a place still opens its card; the card says
          what waits for a fix instead of offering an Unlock it cannot do. */}
      {!loc && selectedLoobricate ? (
        <div ref={setBottomHud} className="loobmap-hud loobmap-hud--bottom">
          {renderPlaceCard(selectedLoobricate, null)}
        </div>
      ) : loc ? (
        <div ref={setBottomHud} className="loobmap-hud loobmap-hud--bottom">
          {selectedLoobricate ? (
            renderPlaceCard(selectedLoobricate, loc)
          ) : (
            <div className={`loobmap-sheet ${sheetOpen ? "is-open" : ""}`}>
              <button
                type="button"
                className="loobmap-sheet__toggle"
                aria-expanded={sheetOpen}
                aria-label={
                  sheetOpen
                    ? "Hide places around you"
                    : "Show places around you"
                }
                onClick={() => setSheetOpen((open) => !open)}
              >
                <span className="loobmap-nearby__title">Places around you</span>
                <span className="loobmap-nearby__count">
                  {loobricatesLoaded
                    ? loobricates.length === 0
                      ? "nothing saved yet"
                      : noCitySpaces
                      ? "No spaces in your city yet"
                      : `${cityLoobricates.filter((l) => unlockedLoobricates.has(l.id)).length} of ${cityLoobricates.length} unlocked`
                    : "loading…"}
                </span>
                <span className="loobmap-sheet__chev" aria-hidden="true" />
              </button>
              {sheetOpen ? (
                <div className="loobmap-sheet__body">
              {loobricates.length === 0 ? (
                <div className="loobmap-empty">
                  <p>
                    {loobricatesLoaded
                      ? "No spaces on the map yet. Every space someone starts becomes a landmark here. Yours could be the first light near you."
                      : "Looking for spaces near you…"}
                  </p>
                  {loobricatesLoaded ? (
                    <button type="button" className="loobmap-card__cta" onClick={startLoobricate}>
                      Start a space
                    </button>
                  ) : null}
                </div>
              ) : noCitySpaces ? (
                <div className="loobmap-empty loobmap-faraway" data-testid="map-no-city-spaces">
                  <p className="loobmap-faraway__hello">No spaces in your city yet</p>
                  <p>
                    Spaces near you show up here as people start them. You could be the
                    first one on your street.
                  </p>
                  <div className="loobmap-faraway__actions">
                    <button type="button" className="loobmap-card__cta" onClick={startLoobricate}>
                      Start one here
                    </button>
                    <a className="loobmap-faraway__near" href="/loobrary?tab=spaces">
                      Browse spaces
                    </a>
                  </div>
                </div>
              ) : (
                <div className="loobmap-nearby__list">
                  {placesNearby.map((item) => {
                    const unlocked = unlockedLoobricates.has(item.id);
                    const dist = haversine(loc.lat, loc.lng, item.latitude, item.longitude);
                    return (
                      <div
                        key={item.id}
                        className={`loobmap-nearby__item loobmap-place ${unlocked ? "is-unlocked" : "is-locked"}`}
                      >
                        <button
                          type="button"
                          className="loobmap-nearby__main"
                          onClick={() => {
                            setSelectedLoobricateId(item.id);
                            lookToward(item.latitude, item.longitude);
                          }}
                          aria-label={`Open ${item.name}, ${unlocked ? "unlocked" : "locked"}, ${formatDist(dist)} away`}
                        >
                          <SpaceIcon
                            className="loobmap-place__icon"
                            name={item.name}
                            type={item.type}
                            image={item.image}
                            height={36}
                          />
                          <span>
                            <strong>{item.name}</strong>
                            <small>
                              {loobricateTypeLabel(item.type)} ·{" "}
                              {unlocked ? "unlocked" : `locked · ${formatDist(dist)} away`}
                            </small>
                          </span>
                        </button>
                        <span className="loobmap-place__badge">
                          {unlocked ? "✓ Unlocked" : "Locked"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="loobmap-nearby__head loobmap-nearby__head--wild">
                <span className="loobmap-nearby__title">Wild nearby</span>
                <span className="loobmap-nearby__count">
                  {unlockedIds.size} of {CREATURES.length} in your circle
                </span>
              </div>
              {nearby.length > 0 ? (
                <div className="loobmap-nearby__list">
                  {nearby.map((s) => {
                    const unlocked = unlockedIds.has(s.companion.id);
                    const inReach = s.inRange && !unlocked;
                    return (
                      <div
                        key={s.companion.id}
                        className={`loobmap-nearby__item ${inReach ? "is-in-range" : ""} ${unlocked ? "is-unlocked" : ""}`}
                        style={{ ["--accent" as string]: s.companion.accent }}
                      >
                        <button
                          type="button"
                          className="loobmap-nearby__main"
                          onClick={() => lookToward(s.lat, s.lng)}
                          aria-label={`Turn toward ${s.companion.name} on the map`}
                        >
                          <img src={s.companion.icon} alt="" />
                          <span>
                            <strong>{s.companion.name}</strong>
                            <small>
                              {unlocked
                                ? `in your circle · ${formatDist(s.distanceM)} away`
                                : inReach
                                ? "within reach, unlock here"
                                : `still wild · ${formatDist(s.distanceM)} away`}
                            </small>
                          </span>
                        </button>
                        <button
                          type="button"
                          className={`loobmap-nearby__invite ${!unlocked && !inReach ? "is-go" : ""}`}
                          onClick={() => void handleNearbyAction(s)}
                          aria-label={
                            unlocked
                              ? `Walk with ${s.companion.name}`
                              : inReach
                              ? `Unlock ${s.companion.name}`
                              : `Show where ${s.companion.name} is, ${formatDist(s.distanceM)} away`
                          }
                          title={!unlocked && !inReach ? "See where they are and walk closer" : undefined}
                        >
                          {unlocked ? "Walk" : inReach ? "Unlock" : "Show"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="loobmap-wild-quiet">
                  No wild companion out near you today. They stay rare, and one might turn up
                  another day.
                </p>
              )}
              {locNote ? (
                <div className="loobmap-nearby__note" role="status">
                  {locNote}
                </div>
              ) : null}
                </div>
              ) : null}
              {companionCelebration ? (
                <div
                  className="loobmap-celebrate loobmap-celebrate--note"
                  role="status"
                  aria-live="polite"
                >
                  <span className="loobmap-celebrate__spark" aria-hidden="true" />
                  <span className="loobmap-celebrate__spark" aria-hidden="true" />
                  <span className="loobmap-celebrate__spark" aria-hidden="true" />
                  <span className="loobmap-celebrate__text">
                    Unlocked! {companionCelebration} joined your circle. Tap {myCompanion.name} above to
                    walk together.
                  </span>
                </div>
              ) : inviteNote ? (
                <span className="loobmap-credit is-note" role="status">
                  {inviteNote}
                </span>
              ) : null}
            </div>
          )}
        </div>
      ) : (
        <div ref={setBottomHud} className="loobmap-hud loobmap-hud--bottom loobmap-hud--ask">
          <div className={`loobmap-need-location${askOpen ? " is-open" : ""}`} role="status">
            <div className="loobmap-need-location__bar">
              <button
                type="button"
                className="loobmap-need-location__summary"
                onClick={() => setAskOpen((open) => !open)}
                aria-expanded={askOpen}
                aria-controls="loobmap-need-location-details"
              >
                <span className="loobmap-need-location__line">Look around now</span>
                <span className="loobmap-need-location__chevron" aria-hidden="true">
                  {askOpen ? "▴" : "▾"}
                </span>
              </button>
              <button
                type="button"
                className="loobmap-need-location__btn"
                onClick={handleLocateClick}
                disabled={locating}
              >
                {locating ? "Finding you…" : "Use my location"}
              </button>
            </div>
            {askOpen ? (
              <div className="loobmap-need-location__details" id="loobmap-need-location-details">
                <p>
                  Every saved place is already on the map where it really is, so you can look
                  around now. Turn on location to see how far each place is and how to walk
                  there; a place unlocks when you scan its QR code at the door.
                </p>
                <p>
                  Loob asks your browser only after you tap the button, and only for that. It
                  never guesses a city.
                </p>
              </div>
            ) : null}
            {locating && slowLocate ? (
              <small className="loobmap-need-location__note" role="status">
                Still searching. A fix can take a moment indoors or in a tunnel.
              </small>
            ) : locNote ? (
              <small className="loobmap-need-location__note">{locNote}</small>
            ) : null}
          </div>
        </div>
      )}

      <CompanionManager
        isOpen={showCompanionManager}
        onClose={() => setShowCompanionManager(false)}
        onSelect={handleCompanionSelect}
      />

      {/* The place page for an unlocked landmark lives in the shell at
          /place/ID (one page, one address); the map no longer overlays a
          second copy of it. */}
    </div>
  );
}

function renderPopup(
  c: CompanionData,
  distanceM: number,
  isMine: boolean,
  unlocked: boolean,
  inRange: boolean,
  unlockRadius: number
): string {
  const traits = c.traits.map((t) => `<span class="loobmap-tag">${t}</span>`).join("");
  let action = "";
  if (isMine) {
    action = `<div class="loobmap-popup__mine">Walking with you</div>`;
  } else if (unlocked) {
    action = `<button type="button" class="loobmap-popup__btn" data-spawn-action style="--accent:${c.accent}">Walk with ${c.name}</button>`;
  } else if (inRange) {
    action = `<button type="button" class="loobmap-popup__btn" data-spawn-action style="--accent:${c.accent}">Unlock ${c.name}</button>`;
  } else {
    action = `<div class="loobmap-popup__wait">Still wild. Get within ${Math.round(unlockRadius)} m to unlock ${c.name}</div>`;
  }
  return `
    <div class="loobmap-card">
      <div class="loobmap-card__head">
        <img src="${c.icon}" alt="" class="loobmap-card__img" />
        <div>
          <div class="loobmap-card__name">${c.name}</div>
          <div class="loobmap-card__role">${c.role}</div>
        </div>
      </div>
      <p class="loobmap-card__desc">${c.description}</p>
      <div class="loobmap-card__tags">${traits}</div>
      ${!isMine && distanceM > 0 ? `<div class="loobmap-card__dist">${formatDist(distanceM)} away</div>` : ""}
      ${action}
    </div>`;
}
