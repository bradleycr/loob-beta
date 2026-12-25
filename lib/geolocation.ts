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
};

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

export function failureToGeoIssue(error: GeolocationPositionError): GeoFailure {
  if (error?.code === 1) return "denied";
  if (error?.code === 2) return "unavailable";
  return "timeout";
}

export function locationFailureMessage(issue: GeoFailure, env: GeoEnvironment): string {
  if (!env.secure) {
    return "Location needs a secure connection, so open https://loob.vercel.app and try again.";
  }
  if (!env.hasGeolocation || issue === "unsupported") {
    return "This browser can't share location, so open loob.vercel.app in Safari or Chrome.";
  }
  const ios = isIosDevice(env);
  const inApp = isInAppBrowser(env);

  if (issue === "denied") {
    if (inApp) {
      return "Open loob.vercel.app in Safari or Chrome, allow location, then try again.";
    }
    if (ios) {
      if (/CriOS|FxiOS|EdgiOS/i.test(env.userAgent)) {
        return "Allow Location for Chrome in Settings → Privacy & Security → Location Services, then try again.";
      }
      return env.standalone
        ? "iPhone is blocking location for this app, so open Settings → Privacy & Security → Location Services → Safari Websites, choose While Using, and reopen Loob."
        : "Allow Safari location in Settings → Privacy & Security → Location Services → Safari Websites → While Using, then try again.";
    }
    return "Allow location for loob.vercel.app in your browser settings, then try again.";
  }

  if (issue === "unavailable") {
    return "Your phone can't find a location fix, so move near a window and try again.";
  }

  // Timeout, including a prompt that the browser never showed.
  if (inApp) {
    return "Open loob.vercel.app in Safari or Chrome, allow location, then try again.";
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

const REQUEST_TIMEOUT_MS = 15000;
const SAFETY_TIMEOUT_MS = 12000;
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

    let settled = false;
    const finish = (issue?: GeoFailure) => {
      if (this.disposed || attempt !== this.attempt || settled) return;
      settled = true;
      this.clearSafety();
      this.callbacks.onLocatingChange(false);
      if (issue) this.callbacks.onFailure(issue);
    };

    // A permission prompt can stay on screen without ever resolving. Stop
    // spinning after this long; a late real fix is still accepted below.
    this.safetyTimer = setTimeout(() => finish("timeout"), SAFETY_TIMEOUT_MS);

    try {
      this.geolocation.getCurrentPosition(
        (position) => {
          if (this.disposed || attempt !== this.attempt) return;
          // A late fix after the safety message is good news: use it.
          settled = true;
          this.clearSafety();
          this.callbacks.onLocatingChange(false);
          this.callbacks.onPosition(position);
          this.startWatch();
        },
        (error) => finish(failureToGeoIssue(error)),
        { enableHighAccuracy: true, timeout: REQUEST_TIMEOUT_MS, maximumAge: 0 }
      );
    } catch {
      finish("unsupported");
    }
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
        { enableHighAccuracy: false, maximumAge: 10000, timeout: WATCH_TIMEOUT_MS }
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
