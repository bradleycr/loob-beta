"use client";

// Loob Companion Map — a live map of the companions in your world.
// Open-source stack: MapLibre GL JS (BSD-3) + OpenFreeMap dark vector basemap
// (OpenMapTiles schema, OpenStreetMap data, no API key).
//
// Your companion walks beside your pin. Everyone else is still wild:
// get within reach of a wild companion to unlock them into your circle, then
// choose in chat who walks with you. Unlocking never changes your companion.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import maplibregl, { Map as MlMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./LoobCompanionMap.css";
import { useGlobalState } from "./GlobalStateContext";
import type { Companion } from "./GlobalStateContext";
import AvatarFigure from "./AvatarFigure";
import { normalizeAvatar, avatarFigureMarkup } from "@/lib/avatar";
import {
  CREATURES,
  baseLoobCompanion,
  isStarterCompanion,
  normalizeCompanionIds,
  type CompanionData,
} from "@/lib/companions";

// No hard-coded fallback city: without a real fix the map stays in a neutral
// world view and asks for location instead of pretending you are in Berlin.
// The last real position is remembered locally across visits.
const LAST_POSITION_KEY = "loobMapLastRealPosition";
const WORLD_CENTER: [number, number] = [15, 25];
const WORLD_ZOOM = 1.6;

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
  label: string;
  isReal: boolean;
};

type Anchor = { lat: number; lng: number };

function readSavedPosition(): UserLocation | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LAST_POSITION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { lat?: unknown; lng?: unknown };
    const lat = parsed?.lat;
    const lng = parsed?.lng;
    if (typeof lat !== "number" || typeof lng !== "number") return null;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat, lng, label: "Last seen area", isReal: false };
  } catch {
    return null;
  }
}

function rememberPosition(lat: number, lng: number): void {
  try {
    window.localStorage.setItem(LAST_POSITION_KEY, JSON.stringify({ lat, lng }));
  } catch {
    // Storage may be unavailable (private mode / quota): location still works live.
  }
}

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

export default function LoobCompanionMap() {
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

  const savedStart = useMemo(() => readSavedPosition(), []);
  const [loc, setLoc] = useState<UserLocation | null>(savedStart);
  // The wild companions roam around the first real place you opened the Map,
  // so walking changes the distance between you and them.
  const [spawnAnchor, setSpawnAnchor] = useState<Anchor | null>(
    savedStart ? { lat: savedStart.lat, lng: savedStart.lng } : null
  );
  const anchorSetRef = useRef(!!savedStart);
  const locRef = useRef<UserLocation | null>(loc);
  locRef.current = loc;
  const watchIdRef = useRef<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [locNote, setLocNote] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [inviteNote, setInviteNote] = useState<string | null>(null);
  // Which way you are facing: compass heading (deg from north) or the HUD label.
  const [facing, setFacing] = useState<string | null>(null);
  const [compassEnabled, setCompassEnabled] = useState(false);
  const compassHeadingRef = useRef<number | null>(null);
  const gpsHeadingRef = useRef<number | null>(null);
  const facingRef = useRef<string | null>(null);
  const beamMarkerRef = useRef<Marker | null>(null);

  // Street-level camera: pitched down toward the horizon with a slight
  // bearing so extruded buildings read as a city around your feet. Start
  // close (street level), and slightly wider/flatter only on short viewports
  // where the HUD covers a larger share of the map.
  const camera = useMemo(() => {
    const isShort = typeof window !== "undefined" && window.innerHeight < 560;
    return isShort
      ? { zoom: 16.4, pitch: 46, bearing: -16 }
      : { zoom: 17.1, pitch: 58, bearing: -20 };
  }, []);
  const [tilted, setTilted] = useState(true);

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

  const locate = useCallback(() => {
    const settleWithoutFix = (message: string) => {
      setLocating(false);
      const known = locRef.current ?? readSavedPosition();
      if (known && !locRef.current) {
        locRef.current = known;
        setLoc(known);
        if (!anchorSetRef.current) {
          anchorSetRef.current = true;
          setSpawnAnchor({ lat: known.lat, lng: known.lng });
        }
        const m = mapRef.current;
        if (m) {
          m.flyTo({
            center: [known.lng, known.lat],
            zoom: camera.zoom,
            pitch: tilted ? camera.pitch : 0,
            bearing: tilted ? camera.bearing : 0,
            speed: 1.1,
          });
        }
      }
      setLocNote(
        known
          ? "Location off — showing your last seen area"
          : message
      );
    };

    const applyPosition = (pos: GeolocationPosition, fly: boolean) => {
      const next: UserLocation = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        label: "Your location",
        isReal: true,
      };
      const isFirstFix = locRef.current === null || !locRef.current.isReal;
      locRef.current = next;
      setLoc(next);
      rememberPosition(next.lat, next.lng);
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
      if (fly || isFirstFix) {
        const m = mapRef.current;
        if (m) m.flyTo({ center: [pos.coords.longitude, pos.coords.latitude], zoom: camera.zoom, pitch: tilted ? camera.pitch : 0, bearing: tilted ? camera.bearing : 0, speed: 1.1 });
      }
    };

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      settleWithoutFix("This browser has no geolocation — enable location to see who's nearby.");
      return;
    }
    setLocating(true);
    let settled = false;
    // Some browsers leave a geolocation request hanging on a permission prompt.
    // Never strand the Map on "Locating…": after a short wait, keep any last
    // known real position and otherwise ask for location.
    const safetyTimer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      settleWithoutFix("No location yet — turn on location to see who's nearby.");
    }, 9000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        settled = true;
        window.clearTimeout(safetyTimer);
        applyPosition(pos, true);
        setLocating(false);
        setLocNote(null);
      },
      () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(safetyTimer);
        settleWithoutFix("Location off — turn on location to see who's nearby.");
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );

    // Keep following you while the Map is open so "walk closer" is real.
    if (watchIdRef.current == null && typeof navigator.geolocation.watchPosition === "function") {
      try {
        watchIdRef.current = navigator.geolocation.watchPosition(
          (pos) => applyPosition(pos, false),
          () => {
            // Permission or signal changes: keep the last known position.
          },
          { enableHighAccuracy: false, maximumAge: 15000, timeout: 20000 }
        );
      } catch {
        // watchPosition is optional; tapping Locate still works.
      }
    }
  }, [camera, applyHeading, tilted]);

  // Ask once for the real position on mount.
  useEffect(() => {
    locate();
    return () => {
      if (watchIdRef.current != null && typeof navigator !== "undefined" && navigator.geolocation) {
        try {
          navigator.geolocation.clearWatch(watchIdRef.current);
        } catch {
          // ignore
        }
      }
      watchIdRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    const startLoc = loc;
    const startRing = startLoc
      ? ringAround(startLoc.lat, startLoc.lng, 400)
      : { type: "FeatureCollection" as const, features: [] };
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLE_URL,
      center: startLoc ? [startLoc.lng, startLoc.lat] : WORLD_CENTER,
      zoom: startLoc ? camera.zoom : WORLD_ZOOM,
      pitch: startLoc ? camera.pitch : 0,
      bearing: startLoc ? camera.bearing : 0,
      attributionControl: false,
      maxPitch: 72,
      antialias: true,
    });
    mapRef.current = map;
    map.on("error", (event) => {
      // Keep the HUD usable even if a tile host hiccups; don't crash the map.
      console.warn("[loobmap] map error", event?.error ?? event);
    });
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");
    map.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }), "bottom-right");
    map.on("load", () => {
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

  // Spawns: anchored at discoveryLocation when near it, otherwise roaming
  // around the anchor at least a short walk away.
  const spawns: Spawn[] = useMemo(() => {
    if (!loc || !spawnAnchor) return [];
    return CREATURES.map((c, index) => {
      const seed = roamSeed(c.id);
      if (c.discoveryLocation) {
        const d = haversine(loc.lat, loc.lng, c.discoveryLocation.lat, c.discoveryLocation.lng);
        if (d <= ROAM_MAX_DISCOVERY_M) {
          const radius = c.discoveryLocation.radius || 120;
          return {
            companion: c,
            lat: c.discoveryLocation.lat,
            lng: c.discoveryLocation.lng,
            roaming: false,
            inRange: d <= radius,
            unlockRadius: radius,
            distanceM: d,
          };
        }
      }
      // Spread the roamers around the anchor in distinct compass sectors so
      // their markers don't pile up on one edge of a small phone map.
      const bearing = (index * (360 / CREATURES.length) + (seed % 24) + 360) % 360;
      const distM = ROAM_MIN_M + (seed % ROAM_SPREAD_M);
      const [sLng, sLat] = destPoint(spawnAnchor.lat, spawnAnchor.lng, bearing, distM);
      const distanceM = haversine(loc.lat, loc.lng, sLat, sLng);
      return {
        companion: c,
        lat: sLat,
        lng: sLng,
        roaming: true,
        inRange: distanceM <= WILD_UNLOCK_RADIUS_M,
        unlockRadius: WILD_UNLOCK_RADIUS_M,
        distanceM,
      };
    });
  }, [loc, spawnAnchor]);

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
        mapRef.current?.flyTo({
          center: [spawn.lng, spawn.lat],
          zoom: camera.zoom + 0.4,
          pitch: camera.pitch,
          speed: 1.1,
        });
        showNote(`Get within ${Math.round(spawn.unlockRadius)} m of ${companion.name} to unlock them`);
        return;
      }

      try {
        const unlocked = await unlock(companion as unknown as Companion);
        if (unlocked) {
          showNote(`${companion.name} unlocked — open your circle in chat to walk together`);
          popup?.remove();
        } else {
          showNote(`Couldn't unlock ${companion.name} — try again`);
        }
      } catch (err) {
        showNote(err instanceof Error ? err.message : `Couldn't unlock ${companion.name}`);
      }
    },
    [camera.pitch, camera.zoom, showNote]
  );

  const performSpawnActionRef = useRef(performSpawnAction);
  performSpawnActionRef.current = performSpawnAction;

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
          ? `${s.companion.name} is within reach — tap to unlock`
          : `${s.companion.name} is ${formatDist(s.distanceM)} away`
      );
    }
  }, [spawns, mapReady, myCompanion.id, unlockedIds]);

  // Nearby list, closest first (own companion excluded).
  const nearby = useMemo(() => {
    return spawns
      .filter((s) => s.companion.id !== myCompanion.id)
      .sort((a, b) => a.distanceM - b.distanceM)
      .slice(0, 6);
  }, [spawns, myCompanion.id]);

  const flyTo = (lat: number, lng: number) => {
    mapRef.current?.flyTo({
      center: [lng, lat],
      zoom: camera.zoom + 0.5,
      pitch: tilted ? camera.pitch : 0,
      bearing: tilted ? camera.bearing : 0,
      speed: 1.1,
    });
  };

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
    flyTo(s.lat, s.lng);
    showNote(`Get within ${Math.round(s.unlockRadius)} m of ${s.companion.name} to unlock them`);
  };

  useEffect(() => {
    if (!inviteNote) return;
    const timer = window.setTimeout(() => setInviteNote(null), 3600);
    return () => window.clearTimeout(timer);
  }, [inviteNote]);

  // Locate doubles as the iOS compass permission gesture.
  const handleLocateClick = () => {
    void requestCompass();
    locate();
  };

  // Swap between the street-level 3D tilt and a flat top-down map.
  const handleTiltToggle = () => {
    const next = !tilted;
    setTilted(next);
    const m = mapRef.current;
    if (m) {
      m.easeTo({
        pitch: next ? camera.pitch : 0,
        bearing: next ? camera.bearing : 0,
        zoom: next ? camera.zoom : camera.zoom + 0.7,
        duration: 700,
      });
    }
  };

  return (
    <div className="loobmap-root">
      <div ref={containerRef} className="loobmap-canvas" />

      {/* Top HUD: where you are + who walks with you */}
      <div className="loobmap-hud loobmap-hud--top">
        <div className="loobmap-chip loobmap-chip--you">
          <span className="loobmap-chip__you" aria-hidden="true">
            <AvatarFigure avatar={avatar} size={26} />
          </span>
          <span className={`loobmap-chip__pulse ${loc?.isReal ? "is-live" : ""}`} />
          <span className="loobmap-chip__text">
            <strong>{loc ? (loc.isReal ? "You are here" : loc.label) : "Location off"}</strong>
            <small>
              {loc
                ? loc.isReal
                  ? facing
                    ? `Live GPS · facing ${facing}`
                    : "Live GPS"
                  : locNote ?? "Last seen area · tap Locate to refresh"
                : locNote ?? "Turn on location to explore"}
            </small>
          </span>
        </div>
        <div className="loobmap-chip loobmap-chip--companion">
          <img src={myCompanion.icon} alt="" className="loobmap-chip__avatar" />
          <span className="loobmap-chip__text">
            <strong>{myCompanion.name}</strong>
            <small>
              {hasStarter
                ? isStarter
                  ? "Your first companion"
                  : myCompanion.role
                : "No companion yet — choose in chat"}
            </small>
          </span>
        </div>
      </div>

      {/* Locate button + 3D/2D tilt toggle */}
      <button
        type="button"
        className={`loobmap-tilt ${tilted ? "is-3d" : ""}`}
        onClick={handleTiltToggle}
        aria-pressed={tilted}
        disabled={!loc}
        title={tilted ? "Flat map" : "Street-level 3D"}
      >
        {tilted ? "3D" : "2D"}
      </button>
      <button type="button" className="loobmap-locate" onClick={handleLocateClick} disabled={locating}>
        {locating ? "Locating…" : "Locate me"}
      </button>

      {/* Bottom sheet: nearby companions (only once we know where you are) */}
      {loc ? (
        <div className="loobmap-hud loobmap-hud--bottom">
          <div className="loobmap-nearby__head">
            <span className="loobmap-nearby__title">Wild nearby</span>
            <span className="loobmap-nearby__count">
              {unlockedIds.size} of {CREATURES.length} in your circle
            </span>
          </div>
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
                    onClick={() => flyTo(s.lat, s.lng)}
                    aria-label={`Show ${s.companion.name} on the map`}
                  >
                    <img src={s.companion.icon} alt="" />
                    <span>
                      <strong>{s.companion.name}</strong>
                      <small>
                        {unlocked
                          ? `in your circle · ${formatDist(s.distanceM)} away`
                          : inReach
                          ? "within reach — unlock here"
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
                        : `Show where ${s.companion.name} is — ${formatDist(s.distanceM)} away`
                    }
                    title={!unlocked && !inReach ? "See where they are and walk closer" : undefined}
                  >
                    {unlocked ? "Walk" : inReach ? "Unlock" : "Find"}
                  </button>
                </div>
              );
            })}
          </div>
          <span className={`loobmap-credit ${inviteNote ? "is-note" : ""}`} role="status">
            {inviteNote ?? "Map data © OpenStreetMap · OpenFreeMap · MapLibre"}
          </span>
        </div>
      ) : (
        <div className="loobmap-hud loobmap-hud--bottom loobmap-hud--ask">
          <div className="loobmap-need-location" role="status">
            <strong>Turn on location to start exploring</strong>
            <p>Loob only shows companions around where you really are — it never guesses a city.</p>
            <button
              type="button"
              className="loobmap-need-location__btn"
              onClick={handleLocateClick}
              disabled={locating}
            >
              {locating ? "Finding you…" : "Use my location"}
            </button>
            {locNote ? <small className="loobmap-need-location__note">{locNote}</small> : null}
            <span className="loobmap-credit">
              Map data © OpenStreetMap · OpenFreeMap · MapLibre
            </span>
          </div>
        </div>
      )}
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
    action = `<div class="loobmap-popup__wait">Still wild — get within ${Math.round(unlockRadius)} m to unlock ${c.name}</div>`;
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
