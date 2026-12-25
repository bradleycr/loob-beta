// Mobile-safe geolocation lifecycle for the Map.
//
// iOS Safari can leave getCurrentPosition() hanging when watchPosition() is
// started at the same time or is still active. Keep one-shot requests and the
// follow watch strictly sequential: get one real fix first, then watch, and
// clear the watch before asking for another fix.

export type GeoFailure = "unsupported" | "insecure" | "denied" | "unavailable" | "timeout";

export type GeoEnvironment = {
  userAgent: string;
  maxTouchPoints: number;
  standalone: boolean;
  secure: boolean;
  hasGeolocation: boolean;
  /** The host the person is actually on, e.g. localhost:3155 or loob.vercel.app. */
  host?: string;
};

const FALLBACK_SITE_HOST = "loob.vercel.app";

/** Name the site the person is looking at, not a hardcoded production host. */
export function siteHost(env: Pick<GeoEnvironment, "host">): string {
  const host = typeof env.host === "string" ? env.host.trim() : "";
  return host || FALLBACK_SITE_HOST;
}

export function currentGeoEnvironment(): GeoEnvironment {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return {
      userAgent: "",
      maxTouchPoints: 0,
      standalone: false,
      secure: false,
      hasGeolocation: false,
    };
  }
  const nav = navigator as Navigator & { standalone?: boolean };
  return {
    userAgent: nav.userAgent || "",
    maxTouchPoints: nav.maxTouchPoints || 0,
    standalone:
      nav.standalone === true ||
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(display-mode: standalone)").matches),
    secure: window.isSecureContext !== false,
    hasGeolocation: "geolocation" in nav,
    host: window.location?.host || "",
  };
}

export function isIosDevice(env: Pick<GeoEnvironment, "userAgent" | "maxTouchPoints">): boolean {
  return (
    /iPad|iPhone|iPod/i.test(env.userAgent) ||
    (/Macintosh/i.test(env.userAgent) && env.maxTouchPoints > 1)
  );
}

export function isInAppBrowser(env: Pick<GeoEnvironment, "userAgent">): boolean {
  return /FBAN|FBAV|Instagram|WhatsApp|Line\/|TikTok|Twitter|MicroMessenger/i.test(env.userAgent);
}

// A location request after a tap behaves much better on phones, especially
// installed iOS web apps. Desktop keeps asking as soon as the Map opens.
export function shouldAutoLocate(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia !== "function") return true;
  return !window.matchMedia("(pointer: coarse)").matches;
}

/** True when the browser has already granted location for this origin. */
export async function hasGrantedLocationPermission(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) return false;
  try {
    const status = await navigator.permissions.query({ name: "geolocation" as PermissionName });
    return status.state === "granted";
  } catch {
    return false;
  }
}

export function failureToGeoIssue(error: GeolocationPositionError): GeoFailure {
  if (error?.code === 1) return "denied";
  if (error?.code === 2) return "unavailable";
  return "timeout";
}

export function locationFailureMessage(issue: GeoFailure, env: GeoEnvironment): string {
  const site = siteHost(env);
  if (!env.secure) {
    return `Location needs a secure connection, so open https://${site} and try again.`;
  }
  if (!env.hasGeolocation || issue === "unsupported") {
    return `This browser can't share location, so open ${site} in Safari or Chrome.`;
  }
  const ios = isIosDevice(env);
  const inApp = isInAppBrowser(env);

  if (issue === "denied") {
    if (inApp) {
      return `Open ${site} in Safari or Chrome, allow location, then try again.`;
    }
    if (ios) {
      if (/CriOS|FxiOS|EdgiOS/i.test(env.userAgent)) {
        return "Allow Location for Chrome in Settings → Privacy & Security → Location Services, then try again.";
      }
      return env.standalone
        ? "iPhone is blocking location for this app, so open Settings → Privacy & Security → Location Services → Safari Websites, choose While Using, and reopen Loob."
        : "Allow Safari location in Settings → Privacy & Security → Location Services → Safari Websites → While Using, then try again.";
    }
    return `Allow location for ${site} in your browser settings, then try again.`;
  }

  if (issue === "unavailable") {
    return "Your phone can't find a location fix, so move near a window and try again.";
  }

  // Timeout, including a prompt that the browser never showed.
  if (inApp) {
    return `Open ${site} in Safari or Chrome, allow location, then try again.`;
  }
  if (ios && env.standalone) {
    return "If the prompt hasn't appeared, allow Safari Websites in Location Services, then reopen Loob.";
  }
  if (ios) {
    return "If the prompt hasn't appeared, allow Safari Websites in Location Services, then try again.";
  }
  return "Location is still searching, so move near a window and try again.";
}

type FlowCallbacks = {
  onPosition: (position: GeolocationPosition) => void;
  onFailure: (issue: GeoFailure) => void;
  onLocatingChange: (locating: boolean) => void;
};

// First fix is intentionally coarse: cell/Wi-Fi location resolves in about a
// second on phones. GPS refinement happens in the follow watch. If the quick
// fix times out we retry with high accuracy before giving up.
const REQUEST_TIMEOUT_MS = 12000;
const SAFETY_TIMEOUT_MS = 15000;
const FALLBACK_TIMEOUT_MS = 15000;
const FALLBACK_SAFETY_MS = 18000;
const WATCH_TIMEOUT_MS = 30000;

export class GeolocationFlow {
  private watchId: number | null = null;
  private disposed = false;
  private attempt = 0;
  private safetyTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly geolocation: Geolocation,
    private readonly callbacks: FlowCallbacks
  ) {}

  locate(): void {
    if (this.disposed) return;
    // Never ask for a one-shot fix while a follow watch is active: Safari may
    // treat it as a cancelled request and leave both callbacks silent.
    this.clearWatch();
    const attempt = ++this.attempt;
    this.clearSafety();
    this.callbacks.onLocatingChange(true);

    // A late fix is still useful after a timeout message, so track acceptance
    // separately from whether a failure has already been shown.
    let accepted = false;
    let failureShown = false;
    let requestSeq = 0;
    const finish = (issue?: GeoFailure) => {
      if (this.disposed || attempt !== this.attempt || accepted || failureShown) return;
      failureShown = true;
      this.clearSafety();
      this.callbacks.onLocatingChange(false);
      if (issue) this.callbacks.onFailure(issue);
    };

    const request = (options: PositionOptions, allowFallback: boolean) => {
      if (this.disposed || attempt !== this.attempt || accepted) return;
      const requestId = ++requestSeq;
      this.clearSafety();
      // Safety net for a prompt the browser never resolves. It must be longer
      // than the browser timeout so a normal slow fix isn't reported as failed.
      this.safetyTimer = setTimeout(() => {
        if (this.disposed || attempt !== this.attempt || accepted) return;
        if (allowFallback && !failureShown) requestHighAccuracy();
        else finish("timeout");
      }, allowFallback ? SAFETY_TIMEOUT_MS : FALLBACK_SAFETY_MS);

      try {
        this.geolocation.getCurrentPosition(
          (position) => {
            if (this.disposed || attempt !== this.attempt || accepted) return;
            // A late fix after the safety message is good news: use it.
            accepted = true;
            failureShown = true;
            this.clearSafety();
            this.callbacks.onLocatingChange(false);
            this.callbacks.onPosition(position);
            this.startWatch();
          },
          (error) => {
            if (this.disposed || attempt !== this.attempt || accepted || failureShown) return;
            if (requestId !== requestSeq) return; // a newer attempt superseded this one
            const issue = failureToGeoIssue(error);
            if (allowFallback && (issue === "timeout" || issue === "unavailable")) {
              this.callbacks.onLocatingChange(true);
              requestHighAccuracy();
              return;
            }
            finish(issue);
          },
          options
        );
      } catch {
        finish("unsupported");
      }
    };

    const requestHighAccuracy = () => {
      request(
        { enableHighAccuracy: true, timeout: FALLBACK_TIMEOUT_MS, maximumAge: 0 },
        false
      );
    };

    // Fast coarse fix first (Wi-Fi/cell); this is what makes mobile Chrome feel instant.
    request(
      { enableHighAccuracy: false, timeout: REQUEST_TIMEOUT_MS, maximumAge: 60000 },
      true
    );
  }

  get watching(): boolean {
    return this.watchId != null;
  }

  clearWatch(): void {
    if (this.watchId == null) return;
    const id = this.watchId;
    this.watchId = null;
    try {
      this.geolocation.clearWatch(id);
    } catch {
      // ignore
    }
  }

  dispose(): void {
    this.disposed = true;
    this.attempt += 1;
    this.clearSafety();
    this.clearWatch();
  }

  private startWatch(): void {
    if (this.disposed || this.watchId != null) return;
    if (typeof this.geolocation.watchPosition !== "function") return;
    try {
      this.watchId = this.geolocation.watchPosition(
        (position) => {
          if (this.disposed || this.watchId == null) return;
          this.callbacks.onPosition(position);
        },
        (error) => {
          if (this.disposed) return;
          // Permission can be revoked while the Map is open. Drop the dead
          // watch so the next Locate tap can ask cleanly; otherwise keep the
          // last real position and let the watch retry on its own.
          if (failureToGeoIssue(error) === "denied") {
            this.clearWatch();
            this.callbacks.onFailure("denied");
          }
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: WATCH_TIMEOUT_MS }
      );
    } catch {
      // Following the explorer is optional; one-shot Locate still works.
      this.watchId = null;
    }
  }

  private clearSafety(): void {
    if (this.safetyTimer == null) return;
    clearTimeout(this.safetyTimer);
    this.safetyTimer = null;
  }
}
