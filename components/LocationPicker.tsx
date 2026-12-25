"use client";

/**
 * LocationPicker — lets a Loobricate admin put a place on the Map.
 *
 * Three ways to set the spot, plus the option to leave it blank:
 *  - search an address or place name (OpenStreetMap Nominatim via /api/geocode)
 *  - use my location (browser geolocation, tapped by the admin)
 *  - drop a pin on a small map
 *
 * A Loobricate with no coordinates is still saved fine — it just does not
 * appear as a landmark on the Map (no invented or guessed points).
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import type { Map as MlMap, Marker as MlMarker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

export type PickedLocation = {
  /** Human label for the place (neighbourhood, street, address). */
  label: string;
  latitude: number | null;
  longitude: number | null;
};

export const EMPTY_PICKED_LOCATION: PickedLocation = {
  label: "",
  latitude: null,
  longitude: null,
};

type Props = {
  value: PickedLocation;
  onChange: (next: PickedLocation) => void;
  /** Prefix for input ids so several pickers can coexist. */
  idPrefix?: string;
};

const HINT =
  "Used only to show this Loobricate as a landmark on the Map. Leave it blank and it stays off the map.";

function valid(lat: number | null, lng: number | null): boolean {
  if (lat === null || lng === null) return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (lat === 0 && lng === 0) return false;
  return true;
}

export default function LocationPicker({ value, onChange, idPrefix = "loob-loc" }: Props) {
  const [query, setQuery] = useState(value.label || "");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState<"search" | "gps" | null>(null);
  const [pinOpen, setPinOpen] = useState(false);
  const mapBoxRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MlMap | null>(null);
  const markerRef = useRef<MlMarker | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const hasCoords = valid(value.latitude, value.longitude);

  useEffect(() => {
    setQuery(value.label || "");
  }, [value.label]);

  const setCoords = useCallback(
    (lat: number, lng: number, label?: string) => {
      const rounded = {
        latitude: Math.round(lat * 1e6) / 1e6,
        longitude: Math.round(lng * 1e6) / 1e6,
      };
      onChange({
        label: label !== undefined ? label : value.label,
        latitude: rounded.latitude,
        longitude: rounded.longitude,
      });
    },
    [onChange, value.label]
  );

  const handleLabelChange = (next: string) => {
    setQuery(next);
    onChange({ ...value, label: next });
  };

  const handleSearch = async () => {
    const q = query.trim();
    if (!q) {
      setStatus("Type a street, place or neighbourhood to search.");
      return;
    }
    setBusy("search");
    setStatus(null);
    try {
      const res = await fetch(`/api/geocode?address=${encodeURIComponent(q)}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || typeof data.lat !== "number" || typeof data.lon !== "number") {
        setStatus("Couldn't find that place. Try a street or neighbourhood name.");
        return;
      }
      setCoords(data.lat, data.lon, q);
      setStatus("Found it — the pin is set on the Map.");
    } catch {
      setStatus("Search is unavailable right now. Try a pin or your location instead.");
    } finally {
      setBusy(null);
    }
  };

  const handleUseMyLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatus("This browser can't share a location. Drop a pin instead.");
      return;
    }
    setBusy("gps");
    setStatus("Asking your browser for your location…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(null);
        setCoords(pos.coords.latitude, pos.coords.longitude);
        setStatus("Set to where you are now.");
      },
      () => {
        setBusy(null);
        setStatus(
          "Your browser didn't share a location. Drop a pin or search for the place instead."
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const handleClear = () => {
    setQuery("");
    setStatus(null);
    onChange({ label: "", latitude: null, longitude: null });
  };

  // Small map with a click-to-place pin. Opened only on demand.
  useEffect(() => {
    if (!pinOpen) return;
    let cancelled = false;
    setPinError(null);
    (async () => {
      try {
        if (cancelled || !mapBoxRef.current) return;
        const maplibregl = (await import("maplibre-gl")).default;
        const startLng = hasCoords ? (value.longitude as number) : 13.405;
        const startLat = hasCoords ? (value.latitude as number) : 52.52;
        const map = new maplibregl.Map({
          container: mapBoxRef.current,
          style: "https://tiles.openfreemap.org/styles/dark",
          center: [startLng, startLat],
          zoom: hasCoords ? 15 : 11,
          attributionControl: false,
        });
        mapRef.current = map;
        const placeMarker = (lat: number, lng: number) => {
          if (markerRef.current) {
            markerRef.current.setLngLat([lng, lat]);
            return;
          }
          const el = document.createElement("div");
          el.className = "loobmap-pin-picker__pin";
          el.setAttribute("aria-hidden", "true");
          markerRef.current = new maplibregl.Marker({ element: el, anchor: "bottom" })
            .setLngLat([lng, lat])
            .addTo(map);
        };
        if (hasCoords) placeMarker(value.latitude as number, value.longitude as number);
        map.on("click", (e: any) => {
          setCoords(e.lngLat.lat, e.lngLat.lng);
          placeMarker(e.lngLat.lat, e.lngLat.lng);
        });
      } catch {
        if (!cancelled) setPinError("The pin map couldn't load. Search or use your location instead.");
      }
    })();
    return () => {
      cancelled = true;
      markerRef.current = null;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // Only rebuild when the picker opens/closes; marker moves are handled on click.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinOpen]);

  return (
    <div className="loob-loc-picker">
      <label className="loob-loc-picker__label" htmlFor={`${idPrefix}-query`}>
        Location <span className="loob-loc-picker__optional">(optional)</span>
      </label>
      <div className="loob-loc-picker__row">
        <input
          id={`${idPrefix}-query`}
          type="text"
          className="loob-loc-picker__input"
          value={query}
          onChange={(e) => handleLabelChange(e.target.value)}
          placeholder="Street, place or neighbourhood"
          maxLength={120}
          autoComplete="off"
        />
        <button
          type="button"
          className="loob-loc-picker__btn"
          onClick={handleSearch}
          disabled={busy === "search"}
        >
          {busy === "search" ? "Searching…" : "Search"}
        </button>
      </div>
      <div className="loob-loc-picker__actions">
        <button
          type="button"
          className="loob-loc-picker__btn"
          onClick={handleUseMyLocation}
          disabled={busy === "gps"}
        >
          {busy === "gps" ? "Finding you…" : "Use my location"}
        </button>
        <button
          type="button"
          className="loob-loc-picker__btn"
          onClick={() => setPinOpen((v) => !v)}
          aria-expanded={pinOpen}
        >
          {pinOpen ? "Close pin map" : "Drop a pin"}
        </button>
        {hasCoords || query ? (
          <button type="button" className="loob-loc-picker__btn is-ghost" onClick={handleClear}>
            Clear
          </button>
        ) : null}
      </div>

      {pinOpen ? (
        <div className="loobmap-pin-picker">
          <div ref={mapBoxRef} className="loobmap-pin-picker__map" />
          {pinError ? <p className="loob-loc-picker__status">{pinError}</p> : null}
          <small className="loob-loc-picker__status">
            Tap the map to place the pin. You can also drag the map to look around.
          </small>
        </div>
      ) : null}

      <p className="loob-loc-picker__status" role="status">
        {status ??
          (hasCoords
            ? `Pin set: ${(value.latitude as number).toFixed(5)}, ${(value.longitude as number).toFixed(5)}`
            : "No pin yet — this Loobricate won't show on the Map.")}
      </p>
      <small className="loob-loc-picker__hint">{HINT}</small>
    </div>
  );
}
